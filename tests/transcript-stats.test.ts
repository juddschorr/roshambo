import { describe, expect, it } from 'vitest';
import { formatRate, gameStats, overallStats } from '../src/lib/stats.ts';
import {
  appendRound,
  clearRounds,
  decodeRounds,
  decodeToken,
  deserialize,
  encodeToken,
  loadRounds,
  MAX_ROUNDS,
  recordRound,
  serialize,
  storageKey,
  type KeyValueStore,
  type Round,
} from '../src/lib/transcript.ts';
import { gameFrom, PSR_MD, PSRLS_MD } from './helpers.ts';

const psr = gameFrom(PSR_MD); // A=Paper B=Scissors C=Rock
const psrls = gameFrom(PSRLS_MD); // + D=Lizard E=Spock

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const r = (player: number, computer: number, outcome: Round['outcome']): Round => ({ player, computer, outcome });

describe('token encoding (REQ-STAT-001, REQ-QA-003)', () => {
  it('encodes win / loss / tie', () => {
    expect(encodeToken(psr, 0, 2)).toBe('Ac'); // Paper covers Rock
    expect(encodeToken(psr, 0, 1)).toBe('aB'); // Paper cut by Scissors
    expect(encodeToken(psr, 0, 0)).toBe('A0');
    expect(encodeToken(psrls, 4, 2)).toBe('Ec'); // Spock vaporizes Rock
    expect(encodeToken(psrls, 0, 3)).toBe('aD'); // Lizard eats Paper
  });

  it('decodes Ac / aB / A0', () => {
    expect(decodeToken(psr, 'Ac')).toEqual(r(0, 2, 'win'));
    expect(decodeToken(psr, 'aB')).toEqual(r(0, 1, 'loss'));
    expect(decodeToken(psr, 'A0')).toEqual(r(0, 0, 'tie'));
  });

  it('rejects malformed and hierarchy-inconsistent tokens', () => {
    for (const bad of ['Ab', 'aC', 'a0', 'AB', 'ab', 'Dd', 'D0', 'Aa', 'A', 'Ac!', '00', '?c']) {
      expect(decodeToken(psr, bad), bad).toBeNull();
    }
  });

  it('round-trips every matchup', () => {
    for (let p = 0; p < 5; p++) {
      for (let c = 0; c < 5; c++) {
        const tok = encodeToken(psrls, p, c);
        const back = decodeToken(psrls, tok)!;
        expect([back.player, back.computer]).toEqual([p, c]);
      }
    }
  });

  it('skips corrupt tokens inside a transcript', () => {
    expect(decodeRounds(psr, 'AcXXaBAbB0')).toEqual([r(0, 2, 'win'), r(0, 1, 'loss'), r(1, 1, 'tie')]);
  });
});

describe('serialization and FIFO (REQ-STAT-002..004)', () => {
  it('round-trips through the stored form', () => {
    const rounds = [r(0, 2, 'win'), r(2, 0, 'loss'), r(1, 1, 'tie')];
    const stored = serialize(psr, rounds);
    expect(stored).toBe(`${psr.hash}:AccAB0`);
    expect(deserialize(psr, stored)).toEqual(rounds);
  });

  it('discards history when the rules hash differs', () => {
    expect(deserialize(psr, 'deadbeef:AccA')).toEqual([]);
  });

  it('treats absent or garbage data as empty', () => {
    for (const v of [null, undefined, '', 'nonsense', ':', `${psr.hash}:`]) {
      expect(deserialize(psr, v)).toEqual([]);
    }
  });

  it('evicts the oldest round beyond 100', () => {
    let rounds: Round[] = [];
    for (let i = 0; i < MAX_ROUNDS; i++) rounds = appendRound(rounds, r(0, 0, 'tie'));
    expect(rounds).toHaveLength(100);
    rounds = appendRound(rounds, r(0, 2, 'win'));
    expect(rounds).toHaveLength(100);
    expect(rounds.at(-1)).toEqual(r(0, 2, 'win'));
    expect(serialize(psr, rounds)).toHaveLength(9 + 200);
  });

  it('persists through a key-value store and clears per game', () => {
    const store = memoryStore();
    recordRound(store, psr, r(0, 2, 'win'));
    recordRound(store, psrls, r(4, 2, 'win'));
    expect(store.getItem(storageKey(psr))).toBe(`${psr.hash}:Ac`);
    expect(loadRounds(store, psrls)).toEqual([r(4, 2, 'win')]);
    clearRounds(store, psr);
    expect(loadRounds(store, psr)).toEqual([]);
    expect(loadRounds(store, psrls)).toHaveLength(1);
  });

  it('survives unavailable or throwing storage', () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    expect(loadRounds(broken, psr)).toEqual([]);
    expect(recordRound(broken, psr, r(0, 2, 'win'))).toEqual([r(0, 2, 'win')]);
    expect(() => clearRounds(broken, psr)).not.toThrow();
    expect(loadRounds(null, psr)).toEqual([]);
  });
});

describe('statistics (REQ-STAT-006/007, REQ-QA-003)', () => {
  // PSR: Paper wins x3 vs Rock, loses x1 vs Scissors; Scissors ties x1; Rock loses x1 vs Paper... etc.
  const rounds = [
    r(0, 2, 'win'),
    r(0, 2, 'win'),
    r(0, 2, 'win'),
    r(0, 1, 'loss'),
    r(1, 1, 'tie'),
    r(1, 0, 'win'),
    r(2, 0, 'loss'),
    r(2, 0, 'loss'),
  ];
  const s = gameStats(psr, rounds);

  it('computes per-game totals and win rate', () => {
    expect([s.rounds, s.wins, s.losses, s.ties]).toEqual([8, 4, 3, 1]);
    expect(formatRate(s.winRate)).toBe('50.0%');
  });

  it('computes per-option win rate, nemesis and prey', () => {
    const [paper, scissors, rock] = s.options;
    expect([paper!.rounds, formatRate(paper!.winRate), paper!.nemesis, paper!.prey]).toEqual([4, '75.0%', 1, 2]);
    expect([scissors!.rounds, formatRate(scissors!.winRate), scissors!.nemesis, scissors!.prey]).toEqual([
      2,
      '50.0%',
      null,
      0,
    ]);
    expect([rock!.rounds, formatRate(rock!.winRate), rock!.nemesis, rock!.prey]).toEqual([2, '0.0%', 0, null]);
  });

  it('computes overall per-game nemesis and prey with index tie-break', () => {
    expect(s.nemesis).toBe(0); // lost to Paper twice, Scissors once
    expect(s.prey).toBe(2); // beat Rock 3x, Paper 1x
    const tied = gameStats(psr, [r(0, 2, 'win'), r(1, 0, 'win')]);
    expect(tied.prey).toBe(0); // Paper (0) and Rock (2) each once -> lower index
  });

  it('shows — when no rounds have been played', () => {
    const empty = gameStats(psr, []);
    expect(formatRate(empty.winRate)).toBe('—');
    expect(empty.options.every((o) => o.winRate === null && o.nemesis === null && o.prey === null)).toBe(true);
  });

  it('aggregates across games', () => {
    const total = overallStats([s, gameStats(psrls, [r(4, 2, 'win'), r(0, 3, 'loss')])]);
    expect([total.rounds, total.wins, total.losses, total.ties]).toEqual([10, 5, 4, 1]);
    expect(formatRate(total.winRate)).toBe('50.0%');
    expect(formatRate(overallStats([]).winRate)).toBe('—');
  });

  it('formats to one decimal place', () => {
    expect(formatRate((5 / 8) * 100)).toBe('62.5%');
    expect(formatRate((2 / 3) * 100)).toBe('66.7%');
  });
});
