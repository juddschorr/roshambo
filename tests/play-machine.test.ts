import { describe, expect, it, vi } from 'vitest';
import { layoutGraph } from '../src/lib/graph-layout.ts';
import { beatLabel, createMachine, type Scheduler } from '../src/lib/play-machine.ts';
import { cyclicMd, fixedRng, gameFrom, PSR_MD, PSRLS_MD } from './helpers.ts';

/** Manual scheduler: tick() advances one interval. */
function fakeScheduler() {
  let fn: (() => void) | null = null;
  const scheduler: Scheduler = {
    every(_ms, f) {
      fn = f;
      return () => {
        fn = null;
      };
    },
  };
  return {
    scheduler,
    tick: () => fn?.(),
    get active() {
      return fn !== null;
    },
  };
}

const psr = gameFrom(PSR_MD);

describe('play machine (REQ-PLAY-001, 005-007)', () => {
  it('counts n object beats then SHOOT!, then enables choosing', () => {
    const s = fakeScheduler();
    const beats: string[] = [];
    const m = createMachine({
      game: psr,
      rng: fixedRng(2, 3),
      scheduler: s.scheduler,
      onBeat: (b, shoot) => beats.push(shoot ? 'SHOOT' : beatLabel(psr, b)),
    });
    m.start();
    expect(m.state.phase).toBe('countdown');
    s.tick();
    s.tick();
    s.tick();
    expect(beats).toEqual(['Paper', 'Scissors', 'Rock', 'SHOOT']);
    expect(m.state.phase).toBe('countdown');
    expect(m.choose(0)).toBeNull(); // not yet
    s.tick();
    expect(m.state.phase).toBe('choosing');
    expect(s.active).toBe(false);
  });

  it('has no shot clock and resolves the choice with the injected RNG', () => {
    const s = fakeScheduler();
    const onResult = vi.fn();
    const m = createMachine({ game: psr, rng: fixedRng(2, 3), scheduler: s.scheduler, onResult });
    m.start();
    for (let i = 0; i < 4; i++) s.tick();
    for (let i = 0; i < 100; i++) s.tick(); // waiting does nothing
    expect(m.state.phase).toBe('choosing');
    const result = m.choose(0)!;
    expect(result.sentence).toBe('Paper covers Rock — You Win!');
    expect(m.state.phase).toBe('result');
    expect(onResult).toHaveBeenCalledOnce();
  });

  it('does not consult the RNG before the player chooses', () => {
    const s = fakeScheduler();
    const rng = vi.fn(() => 0);
    const m = createMachine({ game: psr, rng, scheduler: s.scheduler });
    m.start();
    for (let i = 0; i < 4; i++) s.tick();
    expect(rng).not.toHaveBeenCalled();
    m.choose(1);
    expect(rng).toHaveBeenCalledOnce();
  });

  it('aborts from countdown or choosing without a result', () => {
    const s = fakeScheduler();
    const onResult = vi.fn();
    const m = createMachine({ game: psr, rng: fixedRng(0, 3), scheduler: s.scheduler, onResult });
    m.start();
    s.tick();
    m.abort();
    expect(m.state).toEqual({ phase: 'ready', beat: -1, result: null });
    expect(s.active).toBe(false);
    m.start();
    for (let i = 0; i < 4; i++) s.tick();
    m.abort();
    expect(m.state.phase).toBe('ready');
    expect(onResult).not.toHaveBeenCalled();
  });

  it('plays again from the result state', () => {
    const s = fakeScheduler();
    const m = createMachine({ game: psr, rng: fixedRng(0, 3), scheduler: s.scheduler });
    m.start();
    for (let i = 0; i < 4; i++) s.tick();
    m.choose(0);
    m.start();
    expect(m.state).toMatchObject({ phase: 'countdown', beat: 0, result: null });
  });

  it('runs n+1 beats for n=5', () => {
    const s = fakeScheduler();
    const g = gameFrom(PSRLS_MD);
    let count = 0;
    const m = createMachine({ game: g, rng: fixedRng(0, 5), scheduler: s.scheduler, onBeat: () => count++ });
    m.start();
    while (m.state.phase === 'countdown') s.tick();
    expect(count).toBe(6);
  });
});

describe('graph layout', () => {
  it.each([3, 5, 9, 25])('draws one arc per rule and n nodes on the circle (n=%i)', (n) => {
    const g = gameFrom(cyclicMd(n));
    const { nodes, arcs, display } = layoutGraph(g);
    expect(nodes).toHaveLength(n);
    expect(arcs).toHaveLength((n * (n - 1)) / 2);
    for (const node of nodes) expect(Math.hypot(node.x, node.y)).toBeCloseTo(200, 0);
    expect(display.verbsOnArcs).toBe(n <= 9);
  });
});
