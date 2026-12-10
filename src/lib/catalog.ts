/** Build-time game catalog from src/data/games.md (REQ-DATA-001, REQ-VAL-006). */
import source from '../data/games.md?raw';
import { parseGames } from './parse.ts';
import { buildCatalog, type Catalog } from './validate.ts';

export function loadCatalog(markdown: string): Catalog {
  return buildCatalog(parseGames(markdown));
}

export const catalog: Catalog = loadCatalog(source);

for (const bad of catalog.invalid) {
  console.warn(`[roshambo] Skipping game "${bad.title}" (games.md line ${bad.line}):\n  - ${bad.reasons.join('\n  - ')}`);
}
