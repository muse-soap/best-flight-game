// Skyline Courier — shared constants: the world, the aircraft and the course.
// Everything else reads its numbers from here so the game stays tunable in
// one place.

/** Canvas size the game renders at; the page scales it to the window. */
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

/** Horizontal field of view, radians, and the focal length it implies. */
export const FIELD_OF_VIEW = 1.31;
export const FOCAL = VIEW_WIDTH / 2 / Math.tan(FIELD_OF_VIEW / 2);

/** The world is a square of this many metres; the heightfield grid over it. */
export const WORLD_SIZE = 10240;
export const GRID_SIZE = 512;
export const GRID_CELL = WORLD_SIZE / GRID_SIZE;

/** Sea level is altitude 0; the terrain rises from there. */
export const SEA_LEVEL = 0;

/** Fixed simulation step, seconds. The loop never steps coarser than this. */
export const STEP = 1 / 120;

/** Aircraft limits and handling, in metres, seconds and radians. */
export const PLANE = {
  maxSpeed: 88, // m/s, about 171 knots
  stallSpeed: 19, // below this the wing stops holding the nose up
  rotateSpeed: 24, // speed where a gentle pull lifts the plane off
  maxPitch: 0.52,
  minPitch: -0.62,
  maxRoll: 1.05,
  startFuel: 130,
  startTime: 300, // seconds on the mission clock at engine start
  ringTimeBonus: 6, // seconds each ring adds back
};

/** The delivery course: how many rings, and what each is worth. */
export const RING_COUNT = 8;
export const RING_RADIUS = 26;
export const RING_BASE_POINTS = 1000;
export const RING_CENTRE_BONUS = 400;

/** localStorage key for the best score (best effort; storage may refuse). */
export const BEST_KEY = 'skyline-courier-best';

/** Default world seed; ?seed=N in the page URL builds a different valley. */
export const DEFAULT_SEED = 20261126;
