/** Round resolution (REQ-PLAY-007). */
import { randomIndex, type Rng } from './rng.ts';
import { ruleBetween, type Game } from './validate.ts';

export type Outcome = 'win' | 'loss' | 'tie';

export interface RoundResult {
  player: number;
  computer: number;
  outcome: Outcome;
  /** Verb of the deciding rule, or null on a tie. */
  verb: string | null;
  /** e.g. "Paper covers Rock — You Win!" */
  sentence: string;
}

export function outcomeOf(game: Game, player: number, computer: number): Outcome {
  if (player === computer) return 'tie';
  const rule = ruleBetween(game, player, computer);
  if (!rule) throw new Error(`No rule between ${player} and ${computer} in ${game.slug}`);
  return rule.winner === player ? 'win' : 'loss';
}

export function describe(game: Game, player: number, computer: number): RoundResult {
  const outcome = outcomeOf(game, player, computer);
  const name = (i: number) => game.objects[i]!.name;
  if (outcome === 'tie') {
    return { player, computer, outcome, verb: null, sentence: `Tie on ${name(player)}!` };
  }
  const rule = ruleBetween(game, player, computer)!;
  const verdict = outcome === 'win' ? 'You Win!' : 'You Lose!';
  return {
    player,
    computer,
    outcome,
    verb: rule.verb,
    sentence: `${name(rule.winner)} ${rule.verb} ${name(rule.loser)} — ${verdict}`,
  };
}

/** The computer picks only at the moment the player commits (REQ-SEC-001). */
export function playRound(game: Game, player: number, rng: Rng): RoundResult {
  if (!Number.isInteger(player) || player < 0 || player >= game.n) {
    throw new RangeError(`Invalid choice ${player} for ${game.slug}`);
  }
  return describe(game, player, randomIndex(game.n, rng));
}
