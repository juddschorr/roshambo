/**
 * Play page controller. All state lives in this module's closure (REQ-SEC-002); the computer's
 * choice is drawn with crypto.getRandomValues only when the player commits (REQ-SEC-001).
 */
import { beatLabel, createMachine, realScheduler, type MachineState } from '../lib/play-machine.ts';
import { cryptoRng } from '../lib/rng.ts';
import { recordRound, type KeyValueStore } from '../lib/transcript.ts';
import type { Game } from '../lib/validate.ts';
import { createClicker } from './audio.ts';
import { initHighlight } from './kn-highlight.ts';
import { initImageFallbacks } from './badges.ts';

function storage(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

(function init() {
  const root = document.querySelector<HTMLElement>('[data-kn-root]');
  const dataEl = document.getElementById('game-data');
  if (!root || !dataEl?.textContent) return;
  const game = JSON.parse(dataEl.textContent) as Game;

  const q = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const stage = q('[data-stage]');
  const stageText = q('[data-stage-text]');
  const stageHint = q('[data-stage-hint]');
  const result = q('[data-result]');
  const resultPlayer = q('[data-result-player]');
  const resultComputer = q('[data-result-computer]');
  const resultSentence = q('[data-result-sentence]');
  const startBtn = q<HTMLButtonElement>('[data-start]');
  const abortBtn = q<HTMLButtonElement>('[data-abort]');
  const muteBtn = q<HTMLButtonElement>('[data-mute]');
  const live = q('[data-live]');
  const choices = [...root.querySelectorAll<HTMLButtonElement>('[data-choice]')];

  initHighlight(root);
  initImageFallbacks(root);

  const store = storage();
  const clicker = createClicker();

  const renderMute = () => {
    muteBtn.textContent = clicker.muted ? 'Unmute' : 'Mute';
    muteBtn.setAttribute('aria-pressed', String(clicker.muted));
    muteBtn.setAttribute('aria-label', clicker.muted ? 'Sound is off. Unmute' : 'Sound is on. Mute');
  };
  renderMute();
  muteBtn.addEventListener('click', () => {
    clicker.setMuted(!clicker.muted);
    renderMute();
  });

  const SHOOT_CLASSES = ['bg-slate-900', 'text-white', 'border-slate-900', 'dark:bg-slate-100', 'dark:text-slate-900'];
  const OUTCOME_CLASSES = { win: 'text-emerald-600', loss: 'text-rose-600', tie: 'text-slate-600' } as const;

  function showBeat(text: string, shoot: boolean) {
    stageText.textContent = text;
    for (const c of SHOOT_CLASSES) stage.classList.toggle(c, shoot);
    // Restart the pop animation (skipped under prefers-reduced-motion via motion-safe).
    stageText.classList.remove('motion-safe:animate-beat-pop');
    void stageText.offsetWidth;
    stageText.classList.add('motion-safe:animate-beat-pop');
  }

  function badgeFor(index: number): Node {
    const src = root!.querySelector(`[data-choice="${index}"] [data-badge]`);
    return src ? src.cloneNode(true) : document.createTextNode(game.objects[index]!.name);
  }

  let lastPhase: MachineState['phase'] = 'ready';
  function render(state: MachineState) {
    const { phase } = state;
    // Announce when choices open; countdown beats are not announced (too fast).
    if (phase === 'choosing' && lastPhase !== 'choosing') live.textContent = 'Choose your move.';
    lastPhase = phase;
    startBtn.hidden = phase === 'countdown' || phase === 'choosing';
    startBtn.textContent = phase === 'result' ? 'Play Again' : 'Play';
    abortBtn.hidden = !startBtn.hidden;
    for (const b of choices) {
      b.disabled = phase !== 'choosing';
      b.classList.toggle('border-slate-900', phase === 'choosing');
      b.classList.toggle('dark:border-slate-100', phase === 'choosing');
    }

    const showResult = phase === 'result' && state.result !== null;
    result.hidden = !showResult;
    stageText.hidden = showResult;
    stageHint.hidden = phase === 'countdown' || showResult;

    if (phase === 'ready') {
      showBeat('Ready?', false);
      stageHint.textContent = 'Press Play. Choose after “SHOOT!”, no rush.';
    } else if (phase === 'choosing') {
      stageHint.textContent = 'Pick your move below.';
    }
    if (phase !== 'countdown' && phase !== 'choosing') {
      for (const c of SHOOT_CLASSES) stage.classList.remove(c);
    }
    if (showResult) {
      const r = state.result!;
      resultPlayer.replaceChildren(badgeFor(r.player));
      resultComputer.replaceChildren(badgeFor(r.computer));
      resultSentence.textContent = r.sentence;
      resultSentence.className = `text-lg font-bold sm:text-xl ${OUTCOME_CLASSES[r.outcome]}`;
    }
  }

  const machine = createMachine({
    game,
    rng: cryptoRng(),
    scheduler: realScheduler,
    onChange: render,
    onBeat(beat, shoot) {
      showBeat(beatLabel(game, beat), shoot);
      clicker.click(shoot);
    },
    onResult(r) {
      recordRound(store, game, { player: r.player, computer: r.computer, outcome: r.outcome });
      live.textContent = `Computer chose ${game.objects[r.computer]!.name}. ${r.sentence}`;
    },
  });

  startBtn.addEventListener('click', () => {
    clicker.unlock();
    live.textContent = 'Countdown started.';
    machine.start();
    abortBtn.focus();
  });
  abortBtn.addEventListener('click', () => {
    machine.abort();
    live.textContent = 'Round aborted.';
    startBtn.focus();
  });
  for (const b of choices) {
    b.addEventListener('click', () => {
      if (machine.choose(Number(b.dataset.choice))) startBtn.focus();
    });
  }

  render(machine.state);
})();
