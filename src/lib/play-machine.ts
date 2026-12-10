/**
 * Round state machine (REQ-PLAY-001, 005..007, REQ-TEST-001).
 *
 * ready → countdown (n object beats + SHOOT!, one every beatMs) → choosing → result.
 * Abort from countdown/choosing returns to ready without recording anything.
 * The computer's choice is made only inside choose(), at the moment the player commits.
 */
import { playRound, type RoundResult } from './resolve.ts';
import type { Rng } from './rng.ts';
import type { Game } from './validate.ts';

export type Phase = 'ready' | 'countdown' | 'choosing' | 'result';

export interface Scheduler {
  every(ms: number, fn: () => void): () => void;
}

export const realScheduler: Scheduler = {
  every(ms, fn) {
    const id = setInterval(fn, ms);
    return () => clearInterval(id);
  },
};

export interface MachineState {
  phase: Phase;
  /** Countdown beat index: 0..n-1 = objects, n = SHOOT!, -1 when not counting. */
  beat: number;
  result: RoundResult | null;
}

export interface MachineOptions {
  game: Game;
  rng: Rng;
  scheduler: Scheduler;
  beatMs?: number;
  onChange?: (state: MachineState) => void;
  /** Fired on every countdown beat; isShoot marks the final SHOOT! beat. */
  onBeat?: (beat: number, isShoot: boolean) => void;
  onResult?: (result: RoundResult) => void;
}

export function beatLabel(game: Game, beat: number): string {
  return beat >= game.n ? 'SHOOT!' : game.objects[beat]!.name;
}

export function createMachine(opts: MachineOptions) {
  const { game, rng, scheduler, beatMs = 250 } = opts;
  let state: MachineState = { phase: 'ready', beat: -1, result: null };
  let cancel: (() => void) | null = null;

  const set = (next: Partial<MachineState>) => {
    state = { ...state, ...next };
    opts.onChange?.(state);
  };
  const stopTimer = () => {
    cancel?.();
    cancel = null;
  };
  const fireBeat = (beat: number) => {
    set({ beat });
    opts.onBeat?.(beat, beat === game.n);
  };

  return {
    get state() {
      return state;
    },
    start() {
      if (state.phase !== 'ready' && state.phase !== 'result') return;
      set({ phase: 'countdown', result: null });
      fireBeat(0);
      cancel = scheduler.every(beatMs, () => {
        const next = state.beat + 1;
        if (next <= game.n) fireBeat(next);
        else {
          stopTimer();
          set({ phase: 'choosing' });
        }
      });
    },
    abort() {
      if (state.phase !== 'countdown' && state.phase !== 'choosing') return;
      stopTimer();
      set({ phase: 'ready', beat: -1, result: null });
    },
    choose(player: number) {
      if (state.phase !== 'choosing') return null;
      const result = playRound(game, player, rng);
      set({ phase: 'result', beat: -1, result });
      opts.onResult?.(result);
      return result;
    },
    dispose() {
      stopTimer();
    },
  };
}

export type Machine = ReturnType<typeof createMachine>;
