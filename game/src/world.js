// The valley: a seeded heightfield with a river carved through it, a town on
// its bank, patchwork fields, a coastline, and one grass-and-asphalt strip
// to fly from. Terrain height and a baked colour map are generated once at
// load; the renderer samples the colour map, physics samples the height.

import { GRID_CELL, GRID_SIZE, RING_COUNT, RING_RADIUS, WORLD_SIZE } from './config.js';
import { clamp, createNoise2D, createRandom, lerp, smoothstep } from './random.js';

/** The river's centre line, from the north-east hills down to the sea. */
const RIVER_PATH = [
  [9050, 950], [8150, 2050], [7150, 3250], [6250, 4250], [5520, 5250],
  [4650, 6350], [3650, 7450], [2500, 8550], [1250, 9650],
];

/** The town sits on the river's east bank, mid-valley. */
export const TOWN = { x: 5850, z: 5050, radius: 560 };

/** The home strip: a 900 m runway pointing north, just south of town. */
export const RUNWAY = { x: 5050, zNorth: 6120, zSouth: 7020, width: 46, elevation: 7.5 };

/** Where a sortie begins: lined up on the strip, facing north. */
export const START_POSE = { x: RUNWAY.x, z: 6900, heading: 0 };

/** Course waypoints: x, z and how far above the ground the ring floats. */
const COURSE_POINTS = [
  [5050, 5660, 58],
  [5830, 4520, 62],
  [6830, 3480, 70],
  [7950, 2320, 95],
  [7300, 1250, 85],
  [5450, 1650, 72],
  [5740, 4980, 80],
  [5050, 5900, 52],
];

/** Building colours: walls and roofs of the town's blocks. */
const ROOF_PALETTE = ['#9a5f4a', '#7a8894', '#b0a58e', '#6e7f6a', '#8d6e5a', '#a34d3f'];
const FIELD_PALETTE = ['#6f9a44', '#7fae4e', '#a9a254', '#8a9a3f', '#c9b96a', '#7c6a4a', '#5d8a3c'];

/** Distance from a point to one segment of the river path. */
function segmentDistance(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const lengthSq = abx * abx + abz * abz;
  const t = lengthSq === 0 ? 0 : clamp(((px - ax) * abx + (pz - az) * abz) / lengthSq, 0, 1);
  const dx = px - (ax + abx * t);
  const dz = pz - (az + abz * t);
  return Math.hypot(dx, dz);
}

/** Distance from a point to the river's centre line. */
export function riverDistance(x, z) {
  let best = Infinity;
  for (let i = 0; i < RIVER_PATH.length - 1; i += 1) {
    const d = segmentDistance(x, z, RIVER_PATH[i][0], RIVER_PATH[i][1], RIVER_PATH[i + 1][0], RIVER_PATH[i + 1][1]);
    if (d < best) best = d;
  }
  return best;
}

/** Parse a #rrggbb colour into [r, g, b]. */
function parseColour(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

/** Pack r, g, b into one integer for the colour map. */
function packColour(r, g, b) {
  return ((r & 255) << 16) | ((g & 255) << 8) | (b & 255);
}

/** Deterministic small hash of two integers, for field and block patterns. */
function cellHash(a, b, seed) {
  let h = (a * 374761393 + b * 668265263 + seed * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Build the world for a seed: heights, colours, the town's buildings, the
 * cloud deck and the ring course, all derived deterministically.
 */
export function createWorld(seed) {
  const noise = createNoise2D(seed);
  const detailNoise = createNoise2D(seed ^ 0x9e3779b9);
  const heights = new Float32Array(GRID_SIZE * GRID_SIZE);
  const colours = new Uint32Array(GRID_SIZE * GRID_SIZE);

  // --- Heights -------------------------------------------------------------
  for (let j = 0; j < GRID_SIZE; j += 1) {
    for (let i = 0; i < GRID_SIZE; i += 1) {
      const x = (i + 0.5) * GRID_CELL;
      const z = (j + 0.5) * GRID_CELL;
      const hills = Math.pow(noise.fbm(x * 0.00032, z * 0.00032, 4), 1.6) * 135;
      const northEast = clamp((x / WORLD_SIZE - z / WORLD_SIZE + 1) / 2, 0, 1);
      const mountainMask = smoothstep(0.52, 0.82, noise.fbm(x * 0.00011 + 7.3, z * 0.00011 + 2.1, 2)) * (0.25 + 0.75 * northEast);
      const mountains = mountainMask * (170 + 330 * noise.fbm(x * 0.00055 + 3.7, z * 0.00055 + 9.2, 4));
      let h = 6 + hills + mountains;
      // The south-west corner sinks below the sea into a bay.
      const coastT = (z - x * 0.55) / WORLD_SIZE;
      h -= smoothstep(0.5, 0.76, coastT) * 110;
      // The river valley: gentler ground near the water, then the carve.
      const riverDist = riverDistance(x, z);
      h *= 0.5 + 0.5 * smoothstep(240, 780, riverDist);
      if (riverDist < 300) {
        const bed = 3.0;
        h = lerp(bed, h, smoothstep(46, 300, riverDist));
      }
      // The town plateau and the runway flatten what they sit on.
      const townDist = Math.hypot(x - TOWN.x, z - TOWN.z);
      if (townDist < TOWN.radius + 160 && riverDist > 95) {
        h = lerp(9, h, smoothstep(TOWN.radius - 60, TOWN.radius + 160, townDist));
      }
      const runwayDx = Math.abs(x - RUNWAY.x);
      if (z > RUNWAY.zNorth - 190 && z < RUNWAY.zSouth + 190 && riverDist > 80) {
        h = lerp(RUNWAY.elevation, h, smoothstep(60, 190, Math.max(runwayDx, Math.max(RUNWAY.zNorth - z, z - RUNWAY.zSouth, 0))));
      }
      heights[j * GRID_SIZE + i] = h;
    }
  }

  // --- Colours -------------------------------------------------------------
  const fieldPalette = FIELD_PALETTE.map(parseColour);
  const roofPalette = ROOF_PALETTE.map(parseColour);
  for (let j = 0; j < GRID_SIZE; j += 1) {
    for (let i = 0; i < GRID_SIZE; i += 1) {
      const index = j * GRID_SIZE + i;
      const x = (i + 0.5) * GRID_CELL;
      const z = (j + 0.5) * GRID_CELL;
      const h = heights[index];
      const hx = heights[j * GRID_SIZE + Math.min(GRID_SIZE - 1, i + 1)] - heights[j * GRID_SIZE + Math.max(0, i - 1)];
      const hz = heights[Math.min(GRID_SIZE - 1, j + 1) * GRID_SIZE + i] - heights[Math.max(0, j - 1) * GRID_SIZE + i];
      const slope = Math.hypot(hx, hz) / (2 * GRID_CELL);
      const riverDist = riverDistance(x, z);
      const variation = 0.92 + 0.16 * detailNoise.noise(x * 0.004, z * 0.004);
      let rgb;
      if (riverDist < 50) {
        rgb = [46, 104, 134]; // river water
      } else if (h <= 0.15) {
        const depth = clamp(-h / 26, 0, 1);
        rgb = [lerp(64, 32, depth), lerp(128, 84, depth), lerp(158, 118, depth)]; // sea, shallows to deep
      } else if (h < 1.7 || (riverDist < 105 && h < 6)) {
        rgb = [193, 175, 131]; // sand: beach and river banks
      } else {
        // Patchwork fields on the gentle lowland.
        const fieldHash = cellHash(Math.floor(x / 260), Math.floor(z / 260), seed);
        const isField = slope < 0.16 && h < 95 && riverDist > 150;
        rgb = isField ? fieldPalette[Math.floor(fieldHash * fieldPalette.length)].slice() : [98, 138, 62];
        // Forest patches on the mid slopes.
        if (h > 22 && h < 235 && detailNoise.fbm(x * 0.0016 + 4.4, z * 0.0016 + 1.9, 3) > 0.56) rgb = [62, 96, 46];
        // Rock on the steep and the high, snow on the tops.
        if (slope > 0.42 || h > 245) rgb = [122, 114, 104];
        if (h > 395 && slope < 0.75) {
          const snow = smoothstep(395, 500, h);
          rgb = [lerp(rgb[0], 238, snow), lerp(rgb[1], 243, snow), lerp(rgb[2], 246, snow)];
        }
        // Town ground: streets and lot tints on a block grid.
        const townDist = Math.hypot(x - TOWN.x, z - TOWN.z);
        if (townDist < TOWN.radius && riverDist > 60) {
          const onStreet = (x % 92) < 15 || (z % 92) < 15;
          if (onStreet) rgb = [94, 94, 89];
          else {
            const tint = roofPalette[Math.floor(cellHash(Math.floor(x / 92), Math.floor(z / 92), seed ^ 0x51ab) * roofPalette.length)];
            rgb = [lerp(128, tint[0], 0.35), lerp(124, tint[1], 0.35), lerp(112, tint[2], 0.35)];
          }
        }
        // The runway overrides everything it covers.
        const runwayDx = Math.abs(x - RUNWAY.x);
        if (runwayDx < RUNWAY.width / 2 && z > RUNWAY.zNorth && z < RUNWAY.zSouth) {
          rgb = [58, 58, 62];
          const along = (z - RUNWAY.zNorth) % 60;
          if (runwayDx < 1.6 && along < 30) rgb = [226, 226, 220]; // centreline dashes
          if ((z - RUNWAY.zNorth < 42 || RUNWAY.zSouth - z < 42) && runwayDx < 19 && Math.abs(runwayDx % 9) < 4.4) rgb = [226, 226, 220];
        }
      }
      // Baked slope shading: faces tilted away from the sun sit darker.
      const shade = clamp(0.86 + hx * 0.012 - hz * 0.006, 0.62, 1.12) * variation;
      colours[index] = packColour(
        clamp(Math.round(rgb[0] * shade), 0, 255),
        clamp(Math.round(rgb[1] * shade), 0, 255),
        clamp(Math.round(rgb[2] * shade), 0, 255),
      );
    }
  }

  /** Bilinear terrain height at a world position; the sea floor goes negative. */
  function heightAt(x, z) {
    const gx = clamp(x / GRID_CELL - 0.5, 0, GRID_SIZE - 1.001);
    const gz = clamp(z / GRID_CELL - 0.5, 0, GRID_SIZE - 1.001);
    const i = Math.floor(gx);
    const j = Math.floor(gz);
    const fx = gx - i;
    const fz = gz - j;
    const a = heights[j * GRID_SIZE + i];
    const b = heights[j * GRID_SIZE + i + 1];
    const c = heights[(j + 1) * GRID_SIZE + i];
    const d = heights[(j + 1) * GRID_SIZE + i + 1];
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
  }

  /** The height a plane can rest or crash on: open water counts as 0. */
  function groundLevel(x, z) {
    return Math.max(heightAt(x, z), 0);
  }

  /** Packed terrain colour at a world position (nearest cell). */
  function colourAt(x, z) {
    const i = clamp(Math.floor(x / GRID_CELL), 0, GRID_SIZE - 1);
    const j = clamp(Math.floor(z / GRID_CELL), 0, GRID_SIZE - 1);
    return colours[j * GRID_SIZE + i];
  }

  /** True when the point sits on the runway pavement. */
  function isOnRunway(x, z) {
    return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 && z >= RUNWAY.zNorth && z <= RUNWAY.zSouth;
  }

  // --- Town buildings --------------------------------------------------------
  const buildingRandom = createRandom(seed ^ 0x27d4eb2f);
  const buildings = [];
  for (let bx = TOWN.x - TOWN.radius + 46; bx < TOWN.x + TOWN.radius - 30; bx += 92) {
    for (let bz = TOWN.z - TOWN.radius + 46; bz < TOWN.z + TOWN.radius - 30; bz += 92) {
      if (Math.hypot(bx - TOWN.x, bz - TOWN.z) > TOWN.radius - 40) continue;
      if (riverDistance(bx, bz) < 130) continue;
      if (buildingRandom() < 0.22) continue;
      const w = 20 + buildingRandom() * 18;
      const d = 20 + buildingRandom() * 18;
      const tall = buildingRandom();
      const height = 10 + tall * tall * 46;
      buildings.push({
        x: bx + (buildingRandom() - 0.5) * 18,
        z: bz + (buildingRandom() - 0.5) * 18,
        w, d, height,
        roof: ROOF_PALETTE[Math.floor(buildingRandom() * ROOF_PALETTE.length)],
      });
    }
  }

  // --- Clouds ----------------------------------------------------------------
  const cloudRandom = createRandom(seed ^ 0x165667b1);
  const clouds = [];
  for (let i = 0; i < 26; i += 1) {
    clouds.push({
      x: 600 + cloudRandom() * (WORLD_SIZE - 1200),
      z: 600 + cloudRandom() * (WORLD_SIZE - 1200),
      alt: 470 + cloudRandom() * 330,
      radius: 130 + cloudRandom() * 170,
      puffs: 3 + Math.floor(cloudRandom() * 3),
      phase: cloudRandom() * Math.PI * 2,
    });
  }

  // --- The ring course ---------------------------------------------------------
  const rings = COURSE_POINTS.slice(0, RING_COUNT).map(([x, z, clearance], index) => {
    const prev = index === 0 ? [START_POSE.x, START_POSE.z] : COURSE_POINTS[index - 1];
    const next = index + 1 < COURSE_POINTS.length ? COURSE_POINTS[index + 1] : null;
    const dirX = next ? next[0] - x : x - prev[0];
    const dirZ = next ? next[1] - z : z - prev[1];
    const length = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / length;
    const nz = dirZ / length;
    return {
      index,
      x, z,
      alt: groundLevel(x, z) + clearance,
      nx, nz,
      ux: -nz, uz: nx, // the ring's horizontal axis; its other axis is straight up
      radius: RING_RADIUS,
    };
  });

  return { heights, colours, heightAt, groundLevel, colourAt, isOnRunway, buildings, clouds, rings };
}
