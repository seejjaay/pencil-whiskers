/**
 * The cats the player can pick (Settings → Cat), and their person. Every on-screen text that
 * names the cat goes through catName(), so switching cats renames him everywhere.
 * Their art (coats and personality faces) lives in src/view/art/cat.ts.
 */
export type CatId = 'bailey' | 'thomas' | 'fluffy' | 'beanie';

export interface CatInfo {
  id: CatId;
  name: string;
  /** One-line personality, shown under the name in the picker. */
  trait: string;
}

export const CATS: readonly CatInfo[] = [
  { id: 'bailey', name: 'Bailey', trait: 'always amazed' },
  { id: 'thomas', name: 'Thomas', trait: 'always grumpy' },
  { id: 'fluffy', name: 'Fluffy', trait: 'a little sad' },
  { id: 'beanie', name: 'Beanie', trait: 'poker face' },
];

export const DEFAULT_CAT: CatId = 'bailey';

/** His person, whose lap he naps on. */
export const OWNER_NAME = 'Antha';

export function isCatId(v: unknown): v is CatId {
  return CATS.some((c) => c.id === v);
}

export function catInfo(id: CatId): CatInfo {
  return CATS.find((c) => c.id === id) ?? CATS[0];
}

let active: CatId = DEFAULT_CAT;

/** Called whenever the player's pick changes (main.ts keeps it in step with prefs.cat). */
export function setActiveCat(id: CatId): void {
  active = id;
}

export function catName(): string {
  return catInfo(active).name;
}
