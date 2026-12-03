// Hand tracking worker. Receives camera frames as transferred ImageBitmaps, runs
// MediaPipe HandLandmarker, posts back landmarks. The main thread never waits on this.
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { Delegate, FromWorker, HandFrame, ToWorker } from './protocol';
import { LANDMARK_COUNT } from './protocol';

interface WorkerScope {
  postMessage(msg: FromWorker, transfer?: Transferable[]): void;
  onmessage: ((e: MessageEvent<ToWorker>) => void) | null;
}
const scope = self as unknown as WorkerScope;

let landmarker: HandLandmarker | null = null;
let lastTimestamp = -1;

function post(msg: FromWorker, transfer: Transferable[] = []): void {
  scope.postMessage(msg, transfer);
}

async function create(wasmBase: string, modelUrl: string, delegate: Delegate, numHands: number): Promise<HandLandmarker> {
  // `true` = load the ES-module build of the wasm loader, required inside a module worker.
  const fileset = await FilesetResolver.forVisionTasks(wasmBase, true);
  return HandLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: modelUrl, delegate },
    runningMode: 'VIDEO',
    // co-op: every hand in view can draw (src/input/handTracks.ts keeps them apart)
    numHands,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
}

async function init(msg: Extract<ToWorker, { type: 'init' }>): Promise<void> {
  const t0 = performance.now();
  let delegate = msg.delegate;
  let fellBack = false;
  try {
    try {
      landmarker = await create(msg.wasmBase, msg.modelUrl, delegate, msg.maxHands);
    } catch (err) {
      if (delegate !== 'GPU') throw err;
      console.warn('[tracker] GPU delegate failed, falling back to CPU:', err);
      delegate = 'CPU';
      fellBack = true;
      landmarker = await create(msg.wasmBase, msg.modelUrl, delegate, msg.maxHands);
    }
    post({ type: 'ready', delegate, loadMs: performance.now() - t0, fellBack });
  } catch (err) {
    post({ type: 'error', stage: 'init', message: String(err instanceof Error ? err.message : err) });
  }
}

function onFrame(msg: Extract<ToWorker, { type: 'frame' }>): void {
  const { bitmap, frameId } = msg;
  if (!landmarker) {
    bitmap.close();
    return;
  }
  // MediaPipe requires strictly increasing timestamps in VIDEO mode.
  const ts = Math.max(lastTimestamp + 1, Math.round(msg.timestampMs));
  lastTimestamp = ts;
  const t0 = performance.now();
  try {
    const res = landmarker.detectForVideo(bitmap, ts);
    const inferMs = performance.now() - t0;
    const hands: HandFrame[] = [];
    res.landmarks.forEach((pts, h) => {
      if (!pts || pts.length < LANDMARK_COUNT) return;
      const flat = new Float32Array(LANDMARK_COUNT * 3);
      for (let i = 0; i < LANDMARK_COUNT; i++) {
        flat[i * 3] = pts[i].x;
        flat[i * 3 + 1] = pts[i].y;
        flat[i * 3 + 2] = pts[i].z;
      }
      const cat = res.handedness[h]?.[0];
      const name = cat?.categoryName;
      hands.push({ landmarks: flat, score: cat?.score ?? 0, handedness: name === 'Left' || name === 'Right' ? name : null });
    });
    post({ type: 'result', frameId, inferMs, hands }, hands.map((h) => h.landmarks.buffer));
  } catch (err) {
    post({ type: 'error', stage: 'frame', message: String(err instanceof Error ? err.message : err) });
    post({ type: 'result', frameId, inferMs: performance.now() - t0, hands: [] });
  } finally {
    bitmap.close();
  }
}

scope.onmessage = (e) => {
  const msg = e.data;
  if (msg.type === 'init') void init(msg);
  else if (msg.type === 'frame') onFrame(msg);
};
