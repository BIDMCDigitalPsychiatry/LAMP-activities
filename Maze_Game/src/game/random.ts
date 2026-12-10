// Seeded random numbers, so any maze can be rebuilt from its seed.

export const MAX_SEED = 2147483647;

// mulberry32: small, fast, and good enough for shuffling maze walls.
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(): number {
  const crypto = typeof window !== "undefined" ? window.crypto : undefined;
  if (crypto?.getRandomValues) {
    const value = new Uint32Array(1);
    crypto.getRandomValues(value);
    return (value[0] % MAX_SEED) + 1;
  }
  return Math.floor(Math.random() * MAX_SEED) + 1;
}

// Seeds for a session's mazes, derived from one session seed.
export function mazeSeeds(sessionSeed: number, count: number): number[] {
  const random = seededRandom(sessionSeed);
  return Array.from({ length: count }, () => Math.floor(random() * MAX_SEED) + 1);
}
