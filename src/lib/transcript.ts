/** 2-character transcript tokens and localStorage persistence (REQ-STAT-001..004). */
import { outcomeOf, type Outcome } from './resolve.ts';
import { LETTERS, type Game } from './validate.ts';

export const MAX_ROUNDS = 100;
export const STORAGE_PREFIX = 'roshambo:tx:';

export interface Round {
  player: number;
  computer: number;
  outcome: Outcome;
}

export function encodeToken(game: Game, player: number, computer: number): string {
  const P = LETTERS[player]!;
  const C = LETTERS[computer]!;
  switch (outcomeOf(game, player, computer)) {
    case 'tie':
      return `${P}0`;
    case 'win':
      return `${P}${C.toLowerCase()}`;
    case 'loss':
      return `${P.toLowerCase()}${C}`;
  }
}

function letterIndex(ch: string, n: number): number {
  const i = LETTERS.indexOf(ch.toUpperCase());
  return i >= 0 && i < n ? i : -1;
}

/** Decode one token, or return null if malformed or inconsistent with the game's rules. */
export function decodeToken(game: Game, token: string): Round | null {
  if (token.length !== 2) return null;
  const [a, b] = [token[0]!, token[1]!];
  const isUpper = (c: string) => c >= 'A' && c <= 'Z';
  const isLower = (c: string) => c >= 'a' && c <= 'z';
  const player = letterIndex(a, game.n);
  if (player < 0) return null;

  if (b === '0') {
    return isUpper(a) ? { player, computer: player, outcome: 'tie' } : null;
  }
  const computer = letterIndex(b, game.n);
  if (computer < 0 || computer === player) return null;

  let claimed: Outcome;
  if (isUpper(a) && isLower(b)) claimed = 'win';
  else if (isLower(a) && isUpper(b)) claimed = 'loss';
  else return null;

  return outcomeOf(game, player, computer) === claimed ? { player, computer, outcome: claimed } : null;
}

export function encodeRounds(game: Game, rounds: Round[]): string {
  return rounds.map((r) => encodeToken(game, r.player, r.computer)).join('');
}

/** Decode a token string, silently dropping bad tokens. */
export function decodeRounds(game: Game, tokens: string): Round[] {
  const rounds: Round[] = [];
  for (let i = 0; i + 1 < tokens.length; i += 2) {
    const r = decodeToken(game, tokens.slice(i, i + 2));
    if (r) rounds.push(r);
  }
  return rounds;
}

/** Stored form: "<hash>:<tokens>". */
export function serialize(game: Game, rounds: Round[]): string {
  return `${game.hash}:${encodeRounds(game, rounds.slice(-MAX_ROUNDS))}`;
}

/** Parse stored form. Missing, malformed or stale (hash mismatch) data yields []. */
export function deserialize(game: Game, stored: string | null | undefined): Round[] {
  if (typeof stored !== 'string') return [];
  const sep = stored.indexOf(':');
  if (sep < 0 || stored.slice(0, sep) !== game.hash) return [];
  return decodeRounds(game, stored.slice(sep + 1)).slice(-MAX_ROUNDS);
}

/** Append with FIFO eviction beyond MAX_ROUNDS (REQ-STAT-003). */
export function appendRound(rounds: Round[], round: Round, max = MAX_ROUNDS): Round[] {
  const next = [...rounds, round];
  return next.length > max ? next.slice(next.length - max) : next;
}

/** Minimal storage interface (satisfied by window.localStorage). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function storageKey(game: Game): string {
  return STORAGE_PREFIX + game.slug;
}

export function loadRounds(store: KeyValueStore | null, game: Game): Round[] {
  try {
    return store ? deserialize(game, store.getItem(storageKey(game))) : [];
  } catch {
    return [];
  }
}

/** Append a round and persist it. Storage failures are swallowed; the updated list is still returned. */
export function recordRound(store: KeyValueStore | null, game: Game, round: Round): Round[] {
  const rounds = appendRound(loadRounds(store, game), round);
  try {
    store?.setItem(storageKey(game), serialize(game, rounds));
  } catch {
    /* storage full or unavailable: play continues without persistence */
  }
  return rounds;
}

export function clearRounds(store: KeyValueStore | null, game: Game): void {
  try {
    store?.removeItem(storageKey(game));
  } catch {
    /* ignore */
  }
}
