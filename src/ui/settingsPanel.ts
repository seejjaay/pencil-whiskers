import { CATS, catName, type CatId } from '../cat';
import { MAX_HEARTS, MIN_HEARTS, savePrefs, type Prefs } from '../prefs';
import { DIFFICULTIES } from '../game/waves';
import { drawCat } from '../view/art/cat';

export interface SettingsApi {
  open(): void;
  close(): void;
  readonly visible: boolean;
}

/**
 * Settings dialog: which cat naps on Antha's lap, sound, screen shake, camera tint, lives,
 * difficulty, and
 * the way into shape calibration.
 * Real buttons and a real range input, so it works by keyboard; Escape closes it.
 */
export function mountSettings(
  root: HTMLElement,
  prefs: Prefs,
  hooks: { onChange: () => void; onCalibrate: () => void; onClose: () => void; onCatChange: () => void },
): SettingsApi {
  root.innerHTML = '';
  const title = document.createElement('h2');
  title.id = 'settings-title';
  title.textContent = 'Settings';

  const toggle = (label: string, get: () => boolean, set: (v: boolean) => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toggle';
    const render = () => {
      b.textContent = `${label}: ${get() ? 'on' : 'off'}`;
      b.setAttribute('aria-pressed', String(get()));
    };
    b.addEventListener('click', () => {
      set(!get());
      render();
      savePrefs(prefs);
      hooks.onChange();
    });
    render();
    return b;
  };

  // ---- cat picker: four cards, each showing that cat's face, name and personality
  const catGroup = document.createElement('div');
  catGroup.className = 'cats';
  catGroup.setAttribute('role', 'group');
  catGroup.setAttribute('aria-label', 'Cat');
  const catButtons = new Map<CatId, HTMLButtonElement>();
  for (const info of CATS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cat';
    const art = document.createElement('canvas');
    art.setAttribute('aria-hidden', 'true');
    const name = document.createElement('strong');
    name.textContent = info.name;
    const trait = document.createElement('small');
    trait.textContent = info.trait;
    b.append(art, name, trait);
    b.addEventListener('click', () => {
      if (prefs.cat === info.id) return;
      prefs.cat = info.id;
      savePrefs(prefs);
      hooks.onChange();
      renderCats();
      hooks.onCatChange();
    });
    catButtons.set(info.id, b);
    catGroup.append(b);
  }
  const renderCats = () => {
    for (const [id, b] of catButtons) b.setAttribute('aria-pressed', String(prefs.cat === id));
    calibrate.textContent = `Teach ${catName()} my shapes`;
  };
  const paintCats = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    for (const [id, b] of catButtons) {
      const c = b.querySelector('canvas')!;
      c.width = Math.round(112 * dpr);
      c.height = Math.round(76 * dpr);
      const g = c.getContext('2d');
      if (!g) continue;
      // awake ('happy' at t 0 has no squish), so his personality face shows
      g.setTransform(dpr * 0.5, 0, 0, dpr * 0.5, 0, 0);
      drawCat(g, { x: 106, y: 92, mood: 'happy', t: 0, now: 0, lean: 0, cat: id });
    }
  };

  const sound = toggle('Sound', () => prefs.sound, (v) => (prefs.sound = v));
  const shake = toggle('Screen shake', () => prefs.shake, (v) => (prefs.shake = v));

  const tintLabel = document.createElement('label');
  tintLabel.className = 'tint';
  const tintText = document.createElement('span');
  tintText.textContent = 'Camera tint';
  const tint = document.createElement('input');
  tint.type = 'range';
  tint.min = '0';
  tint.max = '0.6';
  tint.step = '0.02';
  tint.value = String(prefs.tint);
  tint.addEventListener('input', () => {
    prefs.tint = Number(tint.value);
    savePrefs(prefs);
    hooks.onChange();
  });
  tintLabel.append(tintText, tint);

  const livesLabel = document.createElement('label');
  livesLabel.className = 'tint';
  const livesText = document.createElement('span');
  const renderLives = () => (livesText.textContent = `Lives: ${prefs.hearts} (next game)`);
  const lives = document.createElement('input');
  lives.type = 'range';
  lives.min = String(MIN_HEARTS);
  lives.max = String(MAX_HEARTS);
  lives.step = '1';
  lives.value = String(prefs.hearts);
  lives.addEventListener('input', () => {
    prefs.hearts = Number(lives.value);
    renderLives();
    savePrefs(prefs);
    hooks.onChange();
  });
  renderLives();
  livesLabel.append(livesText, lives);

  // ---- difficulty: a three-way switch, applied from the next game like lives
  const levelBox = document.createElement('div');
  levelBox.className = 'tint';
  const levelText = document.createElement('span');
  levelText.id = 'difficulty-label';
  levelText.textContent = 'Difficulty (next game)';
  const levelRow = document.createElement('div');
  levelRow.className = 'levels';
  levelRow.setAttribute('role', 'group');
  levelRow.setAttribute('aria-labelledby', levelText.id);
  const renderLevels = () => {
    for (const b of levelRow.children) b.setAttribute('aria-pressed', String(b.getAttribute('data-level') === prefs.difficulty));
  };
  for (const d of DIFFICULTIES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.level = d;
    b.textContent = d[0].toUpperCase() + d.slice(1);
    b.addEventListener('click', () => {
      prefs.difficulty = d;
      renderLevels();
      savePrefs(prefs);
      hooks.onChange();
    });
    levelRow.append(b);
  }
  renderLevels();
  levelBox.append(levelText, levelRow);

  const calibrate = document.createElement('button');
  calibrate.type = 'button';
  calibrate.textContent = `Teach ${catName()} my shapes`;
  calibrate.addEventListener('click', hooks.onCalibrate);

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'primary';
  close.textContent = 'Done';
  close.addEventListener('click', () => api.close());

  renderCats();
  root.append(title, catGroup, sound, shake, tintLabel, livesLabel, levelBox, calibrate, close);
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      api.close();
    }
  });

  let returnFocus: Element | null = null;
  const api: SettingsApi = {
    open() {
      returnFocus = document.activeElement;
      tint.value = String(prefs.tint);
      lives.value = String(prefs.hearts);
      renderLives();
      renderCats();
      renderLevels();
      root.hidden = false;
      paintCats();
      catButtons.get(prefs.cat)?.focus({ preventScroll: true });
    },
    close() {
      if (root.hidden) return;
      root.hidden = true;
      if (returnFocus instanceof HTMLElement) returnFocus.focus({ preventScroll: true });
      hooks.onClose();
    },
    get visible() {
      return !root.hidden;
    },
  };
  return api;
}
