/**
 * "End game": shown only during a run. A run is easy to lose to a stray click, so the first
 * click arms it ("Sure? End game") and only a second click within a few seconds ends the run;
 * otherwise it quietly disarms.
 */
const ARMED_MS = 3000;

export interface EndButtonApi {
  /** Call every frame: shows the button only while a run is going. */
  update(inRun: boolean): void;
}

export function mountEndButton(btn: HTMLButtonElement, onEnd: () => void): EndButtonApi {
  let armedUntil = 0;
  let timer = 0;
  const disarm = () => {
    armedUntil = 0;
    clearTimeout(timer);
    btn.classList.remove('confirm');
    btn.textContent = 'End game';
  };
  btn.addEventListener('click', () => {
    if (performance.now() < armedUntil) {
      disarm();
      onEnd();
      return;
    }
    armedUntil = performance.now() + ARMED_MS;
    btn.classList.add('confirm');
    btn.textContent = 'Sure? End game';
    clearTimeout(timer);
    timer = window.setTimeout(disarm, ARMED_MS);
  });
  return {
    update(inRun) {
      if (btn.hidden === !inRun) return;
      btn.hidden = !inRun;
      if (!inRun) disarm();
    },
  };
}
