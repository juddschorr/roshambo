import { describe, expect, it } from 'vitest';
import { describe as describeRound, outcomeOf, playRound } from '../src/lib/resolve.ts';
import { randomIndex } from '../src/lib/rng.ts';
import { cyclicMd, fixedRng, gameFrom, PSR_MD, PSRLS_MD } from './helpers.ts';

const psr = gameFrom(PSR_MD);
const psrls = gameFrom(PSRLS_MD);

describe('outcome resolution (REQ-TEST-001)', () => {
  it('resolves every n=3 matchup', () => {
    // A=Paper B=Scissors C=Rock
    const expected = [
      ['tie', 'loss', 'win'],
      ['win', 'tie', 'loss'],
      ['loss', 'win', 'tie'],
    ];
    for (let p = 0; p < 3; p++) {
      for (let c = 0; c < 3; c++) expect(outcomeOf(psr, p, c)).toBe(expected[p]![c]);
    }
  });

  it('resolves every n=5 matchup consistently with the rule table', () => {
    for (let p = 0; p < 5; p++) {
      for (let c = 0; c < 5; c++) {
        const out = outcomeOf(psrls, p, c);
        if (p === c) expect(out).toBe('tie');
        else {
          const rule = psrls.rules.find((r) => (r.winner === p && r.loser === c) || (r.winner === c && r.loser === p))!;
          expect(out).toBe(rule.winner === p ? 'win' : 'loss');
          expect(outcomeOf(psrls, c, p)).toBe(out === 'win' ? 'loss' : 'win');
        }
      }
    }
  });

  it.each([7, 25])('is antisymmetric and balanced for n=%i', (n) => {
    const g = gameFrom(cyclicMd(n));
    for (let p = 0; p < n; p++) {
      let wins = 0;
      for (let c = 0; c < n; c++) if (outcomeOf(g, p, c) === 'win') wins++;
      expect(wins).toBe((n - 1) / 2);
    }
  });

  it('builds outcome sentences', () => {
    expect(describeRound(psrls, 0, 2).sentence).toBe('Paper covers Rock — You Win!');
    expect(describeRound(psrls, 4, 3).sentence).toBe('Lizard poisons Spock — You Lose!');
    expect(describeRound(psrls, 1, 1).sentence).toBe('Tie on Scissors!');
  });

  it('uses the injected RNG for the computer choice', () => {
    for (let c = 0; c < 5; c++) {
      expect(playRound(psrls, 0, fixedRng(c, 5)).computer).toBe(c);
    }
  });

  it('rejects out-of-range player choices', () => {
    expect(() => playRound(psr, 3, fixedRng(0, 3))).toThrow(RangeError);
  });
});

describe('randomIndex', () => {
  it('maps [0,1) to [0,n) and clamps edge values', () => {
    expect(randomIndex(3, () => 0)).toBe(0);
    expect(randomIndex(3, () => 0.999999)).toBe(2);
    expect(randomIndex(3, () => 1)).toBe(2);
    expect(randomIndex(3, () => -0.1)).toBe(0);
  });
});
