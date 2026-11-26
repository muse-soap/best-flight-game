// Deterministic randomness: a mulberry32 generator and a seeded value-noise
// field built on it. The terrain, the town and the clouds all draw from
// these, so a seed always builds the same valley — which is what makes the
// staged screenshot scenes reproducible.

/** A small fast seeded PRNG: same seed, same stream, on every machine. */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smoothstepped blend factor for t in [0, 1] between two edges. */
export function smoothstep(edge0, edge1, t) {
  const x = Math.min(1, Math.max(0, (t - edge0) / (edge1 - edge0)));
  return x * x * (3 - 2 * x);
}

/** Linear interpolation. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Clamp v into [lo, hi]. */
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * A 2D value-noise field: random values on an integer lattice (hashed from
 * the seed), bilinearly interpolated with a smooth curve, summed over
 * octaves into fractal Brownian motion in [0, 1].
 */
export function createNoise2D(seed) {
  const random = createRandom(seed);
  const permutation = new Uint8Array(512);
  const values = new Uint8Array(256);
  for (let i = 0; i < 256; i += 1) {
    permutation[i] = i;
    values[i] = Math.floor(random() * 256);
  }
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = permutation[i];
    permutation[i] = permutation[j];
    permutation[j] = swap;
  }
  for (let i = 0; i < 256; i += 1) permutation[256 + i] = permutation[i];

  function lattice(ix, iy) {
    return values[permutation[(permutation[ix & 255] + iy) & 255]] / 255;
  }

  function noise(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const top = lerp(lattice(ix, iy), lattice(ix + 1, iy), sx);
    const bottom = lerp(lattice(ix, iy + 1), lattice(ix + 1, iy + 1), sx);
    return lerp(top, bottom, sy);
  }

  function fbm(x, y, octaves) {
    let sum = 0;
    let amplitude = 0.5;
    let total = 0;
    let frequency = 1;
    for (let octave = 0; octave < octaves; octave += 1) {
      sum += amplitude * noise(x * frequency, y * frequency);
      total += amplitude;
      amplitude *= 0.5;
      frequency *= 2.03;
    }
    return sum / total;
  }

  return { noise, fbm };
}
