/** K_n tournament validation (REQ-VAL-001..007, REQ-DATA-002..005). */
import type { RawGame } from './parse.ts';
import { SLUG_PATTERN, slugify } from './slug.ts';

export const MAX_OBJECTS = 25;
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXY';

export interface GameObject {
  index: number;
  letter: string;
  name: string;
  slug: string;
}

export interface Rule {
  winner: number;
  loser: number;
  verb: string;
}

export interface Game {
  slug: string;
  title: string;
  n: number;
  /** Position in the source file (secondary sort key). */
  order: number;
  objects: GameObject[];
  rules: Rule[];
  /** Short hash of object order + who-beats-whom, used to invalidate stored history. */
  hash: string;
}

export interface InvalidGame {
  title: string;
  order: number;
  line: number;
  reasons: string[];
}

export interface Catalog {
  /** Valid games sorted by n, then definition order. */
  games: Game[];
  invalid: InvalidGame[];
}

export function defaultTitle(objects: string[]): string {
  return objects.join('-');
}

/** FNV-1a 32-bit, as 8 hex chars. */
export function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function rulesHash(objects: string[], rules: Rule[]): string {
  const n = objects.length;
  const beats: string[] = [];
  const winners = new Map<string, number>();
  for (const r of rules) winners.set(`${Math.min(r.winner, r.loser)},${Math.max(r.winner, r.loser)}`, r.winner);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) beats.push(winners.get(`${i},${j}`) === i ? '1' : '0');
  }
  return fnv1a(`${objects.map((o) => o.toLowerCase()).join('\u0000')}|${beats.join('')}`);
}

/** Validate one parsed block. Returns a Game, or the list of reasons it is invalid. */
export function validateGame(raw: RawGame): { game: Game } | { reasons: string[] } {
  const reasons = [...raw.errors];
  const names = raw.objects;
  const n = names.length;

  // REQ-VAL-001
  if (n < 3) reasons.push(`Needs at least 3 objects (has ${n}).`);
  if (n % 2 === 0) reasons.push(`Needs an odd number of objects (has ${n}).`);
  if (n > MAX_OBJECTS) reasons.push(`At most ${MAX_OBJECTS} objects are supported (has ${n}).`);

  // REQ-VAL-002
  const indexByName = new Map<string, number>();
  names.forEach((name, i) => {
    if (name.trim() === '') {
      reasons.push(`Object ${i + 1} has an empty name.`);
      return;
    }
    const key = name.toLowerCase();
    if (indexByName.has(key)) reasons.push(`Duplicate object name "${name}".`);
    else indexByName.set(key, i);
  });
  const objectSlugs = new Map<string, string>();
  for (const name of names) {
    const s = slugify(name);
    const prev = objectSlugs.get(s);
    if (s === '') reasons.push(`Object name "${name}" has no letters or digits.`);
    else if (prev !== undefined && prev.toLowerCase() !== name.toLowerCase()) {
      reasons.push(`Object names "${prev}" and "${name}" produce the same slug "${s}".`);
    } else objectSlugs.set(s, name);
  }

  // REQ-VAL-003 / 004
  const rules: Rule[] = [];
  const pairs = new Map<string, { rule: Rule; line: number }>();
  for (const r of raw.rules) {
    const w = indexByName.get(r.winner.toLowerCase());
    const l = indexByName.get(r.loser.toLowerCase());
    const where = `Line ${r.line}`;
    if (w === undefined) reasons.push(`${where}: unknown winner "${r.winner}".`);
    if (l === undefined) reasons.push(`${where}: unknown loser "${r.loser}".`);
    if (r.verb.trim() === '') reasons.push(`${where}: empty verb.`);
    if (w === undefined || l === undefined) continue;
    if (w === l) {
      reasons.push(`${where}: "${r.winner}" cannot play against itself.`);
      continue;
    }
    const key = `${Math.min(w, l)},${Math.max(w, l)}`;
    const rule = { winner: w, loser: l, verb: r.verb.trim() };
    const existing = pairs.get(key);
    if (existing) {
      const kind = existing.rule.winner === w ? 'Duplicate' : 'Contradictory';
      reasons.push(
        `${where}: ${kind} rule for ${names[w]} vs ${names[l]} (already defined on line ${existing.line}).`,
      );
      continue;
    }
    pairs.set(key, { rule, line: r.line });
    rules.push(rule);
  }

  if (n >= 2 && indexByName.size === n) {
    const missing: string[] = [];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!pairs.has(`${i},${j}`)) missing.push(`${names[i]} vs ${names[j]}`);
      }
    }
    if (missing.length > 0) {
      const expected = (n * (n - 1)) / 2;
      reasons.push(
        `Missing ${missing.length} of ${expected} matchups: ${missing.slice(0, 10).join('; ')}${missing.length > 10 ? '; …' : ''}.`,
      );
    }

    // REQ-VAL-005 (only meaningful once the tournament is otherwise well-formed)
    if (reasons.length === 0) {
      const target = (n - 1) / 2;
      const wins = new Array<number>(n).fill(0);
      for (const r of rules) wins[r.winner]! += 1;
      const unbalanced = wins
        .map((w, i) => ({ w, i }))
        .filter(({ w }) => w !== target)
        .map(({ w, i }) => `${names[i]} beats ${w}`);
      if (unbalanced.length > 0) {
        reasons.push(`Unbalanced: every object must beat exactly ${target}, but ${unbalanced.join(', ')}.`);
      }
    }
  }

  const title = raw.title ?? defaultTitle(names);

  // REQ-DATA-004
  const slug = raw.id ?? slugify(title);
  if (!SLUG_PATTERN.test(slug)) reasons.push(`Invalid id "${slug}": use lowercase letters, digits and hyphens.`);

  if (reasons.length > 0) return { reasons };

  return {
    game: {
      slug,
      title,
      n,
      order: raw.order,
      objects: names.map((name, index) => ({ index, letter: LETTERS[index]!, name, slug: slugify(name) })),
      rules,
      hash: rulesHash(names, rules),
    },
  };
}

export function compareGames(a: Game, b: Game): number {
  return a.n - b.n || a.order - b.order;
}

/** Validate all parsed blocks, rejecting later games whose slug repeats an earlier one. */
export function buildCatalog(raws: RawGame[]): Catalog {
  const games: Game[] = [];
  const invalid: InvalidGame[] = [];
  const seen = new Map<string, string>();
  for (const raw of raws) {
    const result = validateGame(raw);
    const title = raw.title ?? (defaultTitle(raw.objects) || `Game ${raw.order + 1}`);
    if ('reasons' in result) {
      invalid.push({ title, order: raw.order, line: raw.line, reasons: result.reasons });
      continue;
    }
    const clash = seen.get(result.game.slug);
    if (clash) {
      invalid.push({
        title,
        order: raw.order,
        line: raw.line,
        reasons: [`Id "${result.game.slug}" is already used by "${clash}". Add a unique "id:" line.`],
      });
      continue;
    }
    seen.set(result.game.slug, result.game.title);
    games.push(result.game);
  }
  games.sort(compareGames);
  return { games, invalid };
}

/** Look up the rule between two different objects. */
export function ruleBetween(game: Game, a: number, b: number): Rule | undefined {
  return game.rules.find((r) => (r.winner === a && r.loser === b) || (r.winner === b && r.loser === a));
}
