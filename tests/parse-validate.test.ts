import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseGames } from '../src/lib/parse.ts';
import { loadCatalog } from '../src/lib/catalog.ts';
import { buildCatalog, validateGame } from '../src/lib/validate.ts';
import { cyclicMd, PSR_MD, PSRLS_MD } from './helpers.ts';

function reasonsFor(md: string): string[] {
  const [raw] = parseGames(md);
  const result = validateGame(raw!);
  return 'reasons' in result ? result.reasons : [];
}

function swapRow(md: string, from: string, to: string): string {
  expect(md).toContain(from);
  return md.replace(from, to);
}

describe('parsing (REQ-QA-001)', () => {
  it('assigns a default hyphenated title when # heading is absent', () => {
    const { games } = buildCatalog(parseGames(PSR_MD));
    expect(games[0]!.title).toBe('Paper-Scissors-Rock');
    expect(games[0]!.slug).toBe('paper-scissors-rock');
  });

  it('assigns a default title when the # heading is blank', () => {
    const { games } = buildCatalog(parseGames(`#\n${PSR_MD}`));
    expect(games[0]!.title).toBe('Paper-Scissors-Rock');
  });

  it('parses n=3 with letters A..C in listing order', () => {
    const { games } = buildCatalog(parseGames(PSR_MD));
    const g = games[0]!;
    expect(g.n).toBe(3);
    expect(g.objects.map((o) => `${o.letter}=${o.name}`)).toEqual(['A=Paper', 'B=Scissors', 'C=Rock']);
    expect(g.rules).toHaveLength(3);
  });

  it('parses n=5 with titles and verbs', () => {
    const { games, invalid } = buildCatalog(parseGames(PSRLS_MD));
    expect(invalid).toEqual([]);
    expect(games[0]!.title).toBe('Paper-Scissors-Rock-Lizard-Spock');
    expect(games[0]!.rules).toHaveLength(10);
    expect(games[0]!.rules).toContainEqual({ winner: 4, loser: 2, verb: 'vaporizes' });
  });

  it.each([7, 9, 15, 25])('parses a valid n=%i game', (n) => {
    const { games, invalid } = buildCatalog(parseGames(cyclicMd(n)));
    expect(invalid).toEqual([]);
    expect(games[0]!.n).toBe(n);
    expect(games[0]!.rules).toHaveLength((n * (n - 1)) / 2);
    expect(games[0]!.objects.at(-1)!.letter).toBe('ABCDEFGHIJKLMNOPQRSTUVWXY'[n - 1]);
  });

  it('splits multiple blocks on --- and sorts by n then definition order', () => {
    const md = [cyclicMd(5, 'Five A'), PSRLS_MD, PSR_MD, cyclicMd(5, 'Five B')].join('\n---\n');
    const { games } = buildCatalog(parseGames(md));
    expect(games.map((g) => g.title)).toEqual([
      'Paper-Scissors-Rock',
      'Five A',
      'Paper-Scissors-Rock-Lizard-Spock',
      'Five B',
    ]);
  });

  it('honours an explicit id line', () => {
    const { games } = buildCatalog(parseGames(`# Classic\nid: psr\n${PSR_MD}`));
    expect(games[0]!.slug).toBe('psr');
  });

  it('accepts numbered lists, reordered columns, CRLF and case-insensitive names', () => {
    const md = [
      '# Mixed',
      '## Objects',
      '1. Paper',
      '2. Scissors',
      '3. Rock',
      '## Hierarchy',
      '| Verb | Loser | Winner |',
      '|---|---|---|',
      '| covers | rock | paper |',
      '| cuts | PAPER | Scissors |',
      '| crushes | Scissors | Rock |',
    ].join('\r\n');
    const { games, invalid } = buildCatalog(parseGames(md));
    expect(invalid).toEqual([]);
    expect(games[0]!.rules).toContainEqual({ winner: 0, loser: 2, verb: 'covers' });
  });
});

describe('validation (REQ-QA-002)', () => {
  it('rejects even n', () => {
    expect(reasonsFor(cyclicMd(4)).join()).toMatch(/odd number/);
  });

  it('rejects n < 3', () => {
    expect(reasonsFor('## Objects\n- A\n## Hierarchy\n| Winner | Verb | Loser |\n|-|-|-|').join()).toMatch(
      /at least 3/,
    );
  });

  it('rejects n > 25', () => {
    expect(reasonsFor(cyclicMd(27)).join()).toMatch(/At most 25/);
  });

  it('rejects missing pairs', () => {
    const md = PSR_MD.replace('| Rock | crushes | Scissors |\n', '');
    expect(reasonsFor(md).join()).toMatch(/Missing 1 of 3 matchups: Scissors vs Rock/);
  });

  it('rejects duplicate pairs', () => {
    const md = PSR_MD + '| Paper | wraps | Rock |\n';
    expect(reasonsFor(md).join()).toMatch(/Duplicate rule for Paper vs Rock/);
  });

  it('rejects contradictory pairs', () => {
    const md = PSR_MD + '| Rock | dents | Paper |\n';
    expect(reasonsFor(md).join()).toMatch(/Contradictory rule for Rock vs Paper/);
  });

  it('rejects asymmetric degree distributions', () => {
    // Paper beats both others; tournament complete but unbalanced.
    const md = swapRow(PSR_MD, '| Scissors | cuts | Paper |', '| Paper | jams | Scissors |');
    expect(reasonsFor(md).join()).toMatch(/Unbalanced: .*Paper beats 2/);
  });

  it('rejects unknown object references', () => {
    const md = swapRow(PSR_MD, '| Rock | crushes | Scissors |', '| Rock | crushes | Spock |');
    expect(reasonsFor(md).join()).toMatch(/unknown loser "Spock"/);
  });

  it('rejects self matchups and empty verbs', () => {
    const md = PSR_MD + '| Rock | hits | Rock |\n| Paper |  | Scissors |\n';
    const reasons = reasonsFor(md).join();
    expect(reasons).toMatch(/cannot play against itself/);
    expect(reasons).toMatch(/empty verb/);
  });

  it('rejects duplicate (case-insensitive) and empty object names', () => {
    const md = cyclicMd(3, 'Dupes', ['Rock', 'rock', 'Paper']);
    expect(reasonsFor(md).join()).toMatch(/Duplicate object name "rock"/);
  });

  it('rejects missing sections', () => {
    expect(reasonsFor('# Nothing here\n').join()).toMatch(/Missing "## Objects"/);
  });

  it('rejects a later game whose slug duplicates an earlier one', () => {
    const { games, invalid } = buildCatalog(parseGames(`${PSR_MD}\n---\n${PSR_MD}`));
    expect(games).toHaveLength(1);
    expect(invalid[0]!.reasons.join()).toMatch(/already used/);
  });

  it('reports invalid games with title and line but keeps valid ones', () => {
    const { games, invalid } = buildCatalog(parseGames(`${PSR_MD}\n---\n${cyclicMd(4, 'Even')}`));
    expect(games.map((g) => g.title)).toEqual(['Paper-Scissors-Rock']);
    expect(invalid).toHaveLength(1);
    expect(invalid[0]!.title).toBe('Even');
    expect(invalid[0]!.line).toBeGreaterThan(1);
  });
});

describe('rules hash', () => {
  it('ignores verb changes and rule order but changes with object order or winners', () => {
    const base = buildCatalog(parseGames(PSR_MD)).games[0]!.hash;
    const verbs = buildCatalog(parseGames(PSR_MD.replace('covers', 'wraps'))).games[0]!.hash;
    const reordered = buildCatalog(parseGames(cyclicMd(3, null, ['Paper', 'Rock', 'Scissors']))).games[0]!.hash;
    expect(verbs).toBe(base);
    expect(reordered).not.toBe(base);
    expect(base).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe('shipped games.md (REQ-VAL-007)', () => {
  it('contains only valid games', () => {
    const md = readFileSync(new URL('../src/data/games.md', import.meta.url), 'utf8');
    const { games, invalid } = loadCatalog(md);
    expect(invalid).toEqual([]);
    expect(games.length).toBeGreaterThan(0);
  });
});
