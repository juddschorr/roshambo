/** Web Audio percussive clicks for the countdown (REQ-PLAY-002/003). No audio files. */
const MUTE_KEY = 'roshambo:muted';

export function loadMuted(): boolean {
  try {
    // First-time visitors start muted; only an explicit "0" means sound on.
    return localStorage.getItem(MUTE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    /* ignore */
  }
}

export function createClicker() {
  let ctx: AudioContext | null = null;
  let muted = loadMuted();

  return {
    get muted() {
      return muted;
    },
    setMuted(value: boolean) {
      muted = value;
      saveMuted(value);
      if (muted) void ctx?.suspend();
      else this.unlock();
    },
    /** Must be called from a user gesture (Play / unmute click) to satisfy autoplay policies. */
    unlock() {
      if (muted) return;
      try {
        ctx ??= new AudioContext();
        if (ctx.state === 'suspended') void ctx.resume();
      } catch {
        ctx = null;
      }
    },
    click(accent: boolean) {
      if (muted || !ctx) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = accent ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(accent ? 1046.5 : 523.25, t);
      osc.frequency.exponentialRampToValueAtTime(accent ? 880 : 330, t + 0.08);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(accent ? 0.3 : 0.4, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + (accent ? 0.22 : 0.09));
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    },
  };
}
