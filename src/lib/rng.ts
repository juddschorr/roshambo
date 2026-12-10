/** Random source returning a float in [0, 1). Injected so tests are deterministic (REQ-TEST-001). */
export type Rng = () => number;

/** Production RNG backed by crypto.getRandomValues (REQ-SEC-002). */
export function cryptoRng(): Rng {
  const buf = new Uint32Array(1);
  return () => {
    crypto.getRandomValues(buf);
    return buf[0]! / 0x1_0000_0000;
  };
}

/** Uniform index in [0, n). Bias from 32-bit input is below n / 2^32 (negligible for n <= 25). */
export function randomIndex(n: number, rng: Rng): number {
  const i = Math.floor(rng() * n);
  return Math.min(Math.max(i, 0), n - 1);
}
