import { OWNER_NAME, catName } from '../cat';
/**
 * The title / game-over / pause card. DOM rather than canvas so text is crisp and the button
 * is a real, focusable control (Enter / Space work). The card never blocks drawing: only its
 * button takes pointer events, so "draw a circle to start" works with mouse and camera.
 */
export interface PanelApi {
  showTitle(): void;
  showGameOver(result: { score: number; wave: number; bestCombo: number; difficulty: string; quit: boolean }): void;
  showPaused(): void;
  /** Re-renders the card on screen (its text names the cat), without moving focus. */
  refresh(): void;
  hide(): void;
  readonly visible: boolean;
}

export function mountPanel(root: HTMLElement, onPrimary: () => void): PanelApi {
  root.innerHTML = '';
  const title = document.createElement('h1');
  title.id = 'panel-title';
  const lead = document.createElement('p');
  lead.className = 'lead';
  const stats = document.createElement('p');
  stats.className = 'stats';
  const button = document.createElement('button');
  button.type = 'button';
  const hint = document.createElement('p');
  hint.className = 'hint';
  root.append(title, lead, stats, button, hint);
  button.addEventListener('click', onPrimary);

  let last: (() => void) | null = null;
  let focus = true;
  const show = (t: string, l: string, s: string, b: string, h: string) => {
    title.textContent = t;
    lead.textContent = l;
    stats.textContent = s;
    stats.hidden = !s;
    button.textContent = b;
    hint.textContent = h;
    root.hidden = false;
    if (focus) button.focus({ preventScroll: true });
  };
  const remember = (render: () => void) => {
    last = render;
    render();
  };

  return {
    showTitle: () =>
      remember(() => show(
        'Pencil Whiskers',
        `${catName()} is napping on ${OWNER_NAME}’s lap. Household threats are creeping in, each thinking of a shape. Draw that shape in the air to send them packing.`,
        '',
        'Start',
        'Pinch thumb and finger to draw (or hold the mouse button). Draw a circle to start.',
      )),
    showGameOver: (r) =>
      remember(() => show(
        r.quit ? 'Nap’s over' : `${catName()} woke up!`,
        r.quit ? `You ended the game. ${catName()} slept through it all.` : 'Too many threats got through. A nap is never truly over, though.',
        `Score ${r.score.toLocaleString()} · wave ${r.wave} (${r.difficulty}) · best purr streak ${r.bestCombo}`,
        'Play again',
        'Or draw a circle to play again.',
      )),
    showPaused: () => remember(() => show('Paused', `${catName()} is still asleep.`, '', 'Resume', 'P to pause or resume.')),
    refresh: () => {
      if (root.hidden || !last) return;
      focus = false;
      last();
      focus = true;
    },
    hide: () => {
      root.hidden = true;
    },
    get visible() {
      return !root.hidden;
    },
  };
}
