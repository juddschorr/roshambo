/** Statistics computed from decoded transcripts (REQ-STAT-005..007). */
import type { Round } from './transcript.ts';
import type { Game } from './validate.ts';

export interface Tally {
  rounds: number;
  wins: number;
  losses: number;
  ties: number;
  /** Wins / rounds × 100, or null when no rounds. */
  winRate: number | null;
}

export interface OptionStats extends Tally {
  object: number;
  /** Computer object that beat this choice most often, or null. */
  nemesis: number | null;
  /** Computer object this choice beat most often, or null. */
  prey: number | null;
}

export interface GameStats extends Tally {
  game: Game;
  options: OptionStats[];
  nemesis: number | null;
  prey: number | null;
}

function tally(rounds: Round[]): Tally {
  let wins = 0;
  let losses = 0;
  let ties = 0;
  for (const r of rounds) {
    if (r.outcome === 'win') wins++;
    else if (r.outcome === 'loss') losses++;
    else ties++;
  }
  const total = rounds.length;
  return { rounds: total, wins, losses, ties, winRate: total === 0 ? null : (wins / total) * 100 };
}

/** Most frequent computer object among the given rounds; ties go to the lower index. */
function mostFrequentComputer(rounds: Round[], n: number): number | null {
  if (rounds.length === 0) return null;
  const counts = new Array<number>(n).fill(0);
  for (const r of rounds) counts[r.computer]! += 1;
  let best = 0;
  for (let i = 1; i < n; i++) if (counts[i]! > counts[best]!) best = i;
  return best;
}

export function gameStats(game: Game, rounds: Round[]): GameStats {
  const losses = rounds.filter((r) => r.outcome === 'loss');
  const wins = rounds.filter((r) => r.outcome === 'win');
  const options = game.objects.map(({ index }) => {
    const mine = rounds.filter((r) => r.player === index);
    return {
      object: index,
      ...tally(mine),
      nemesis: mostFrequentComputer(mine.filter((r) => r.outcome === 'loss'), game.n),
      prey: mostFrequentComputer(mine.filter((r) => r.outcome === 'win'), game.n),
    };
  });
  return {
    game,
    ...tally(rounds),
    options,
    nemesis: mostFrequentComputer(losses, game.n),
    prey: mostFrequentComputer(wins, game.n),
  };
}

export function overallStats(all: GameStats[]): Tally {
  const rounds = all.reduce((s, g) => s + g.rounds, 0);
  const wins = all.reduce((s, g) => s + g.wins, 0);
  return {
    rounds,
    wins,
    losses: all.reduce((s, g) => s + g.losses, 0),
    ties: all.reduce((s, g) => s + g.ties, 0),
    winRate: rounds === 0 ? null : (wins / rounds) * 100,
  };
}

/** "62.5%" or "—" when there is no data (REQ-STAT-007). */
export function formatRate(rate: number | null): string {
  return rate === null ? '—' : `${rate.toFixed(1)}%`;
}
