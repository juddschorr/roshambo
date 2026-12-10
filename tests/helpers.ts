import { parseGames } from '../src/lib/parse.ts';
import { buildCatalog, type Game } from '../src/lib/validate.ts';

export const PSR_MD = `
## Objects
- Paper
- Scissors
- Rock

## Hierarchy
| Winner | Verb | Loser |
| :--- | :--- | :--- |
| Paper | covers | Rock |
| Scissors | cuts | Paper |
| Rock | crushes | Scissors |
`;

export const PSRLS_MD = `
# Paper-Scissors-Rock-Lizard-Spock

## Objects
- Paper
- Scissors
- Rock
- Lizard
- Spock

## Hierarchy
| Winner | Verb | Loser |
| :--- | :--- | :--- |
| Paper | covers | Rock |
| Paper | disproves | Spock |
| Scissors | cuts | Paper |
| Scissors | decapitates | Lizard |
| Rock | crushes | Scissors |
| Rock | crushes | Lizard |
| Lizard | eats | Paper |
| Lizard | poisons | Spock |
| Spock | smashes | Scissors |
| Spock | vaporizes | Rock |
`;

/** Balanced cyclic tournament: object i beats i+1 .. i+(n-1)/2 (mod n). */
export function cyclicMd(n: number, title: string | null = `Cyclic ${n}`, names?: string[]): string {
  const objs = names ?? Array.from({ length: n }, (_, i) => `Obj${i}`);
  const rows: string[] = [];
  for (let i = 0; i < n; i++) {
    for (let k = 1; k <= (n - 1) / 2; k++) rows.push(`| ${objs[i]} | zaps | ${objs[(i + k) % n]} |`);
  }
  return [
    title === null ? '' : `# ${title}`,
    '',
    '## Objects',
    ...objs.map((o) => `- ${o}`),
    '',
    '## Hierarchy',
    '| Winner | Verb | Loser |',
    '| --- | --- | --- |',
    ...rows,
  ].join('\n');
}

export function gameFrom(md: string): Game {
  const { games, invalid } = buildCatalog(parseGames(md));
  if (invalid.length > 0) throw new Error(JSON.stringify(invalid));
  return games[0]!;
}

/** RNG that returns values chosen to select the given index for an n-object game. */
export function fixedRng(index: number, n: number): () => number {
  return () => (index + 0.5) / n;
}
