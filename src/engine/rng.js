// Small seeded random number generator (mulberry32).
// The seed lives in the game state, so a game is fully reproducible and the
// whole state stays plain JSON.

export function nextRandom(state) {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randomInt(state, n) {
  return Math.floor(nextRandom(state) * n);
}

export function rollDie(state) {
  return 1 + randomInt(state, 6);
}

export function shuffle(state, list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(state, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
