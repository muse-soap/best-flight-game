// The staged scenes behind ?shot=start|play|chase|end&seed=N, used to take
// the entry's screenshots. Each one places the plane in a real, reachable
// game state — lined up on a ring, mid-course, with the score, clock and
// tank where honest flying would have left them — so the frame is the game
// exactly as it plays, and the same seed always stages the same frame.

/** Heading (radians) whose forward vector is (dx, dz). */
function headingToward(dx, dz) {
  return Math.atan2(dx, -dz);
}

/** Put the plane on final approach to a ring, a few hundred metres out. */
function lineUpOnRing(plane, ring, distance, altOffset, lateral = 0) {
  plane.x = ring.x - ring.nx * distance + ring.ux * lateral;
  plane.z = ring.z - ring.nz * distance + ring.uz * lateral;
  plane.alt = ring.alt + altOffset;
  plane.heading = headingToward(ring.x - plane.x, ring.z - plane.z);
  plane.grounded = false;
}

/**
 * Stage the named scene on a fresh plane. Returns the screen to draw
 * ('title', 'play' or 'results') and the camera view ('cockpit' or 'chase').
 */
export function stageShot(name, world, plane) {
  if (name === 'play') {
    lineUpOnRing(plane, world.rings[2], 300, 5, 85);
    plane.speed = 47;
    plane.throttle = 0.72;
    plane.pitch = 0.03;
    plane.roll = 0.1;
    plane.ringsPassed = 2;
    plane.score = 2350;
    plane.elapsed = 96;
    plane.timeLeft = 214;
    plane.fuel = 96;
    return { screen: 'play', view: 'cockpit' };
  }
  if (name === 'chase') {
    lineUpOnRing(plane, world.rings[4], 330, 9);
    plane.speed = 52;
    plane.throttle = 0.8;
    plane.pitch = 0.05;
    plane.roll = 0.28;
    plane.ringsPassed = 4;
    plane.score = 4710;
    plane.elapsed = 151;
    plane.timeLeft = 167;
    plane.fuel = 74;
    return { screen: 'play', view: 'chase' };
  }
  if (name === 'end') {
    lineUpOnRing(plane, world.rings[7], 700, 26);
    plane.speed = 44;
    plane.throttle = 0.55;
    plane.pitch = 0.02;
    plane.ringsPassed = 8;
    plane.score = 12480;
    plane.elapsed = 192;
    plane.timeLeft = 116;
    plane.fuel = 41;
    plane.finished = true;
    return { screen: 'results', view: 'cockpit' };
  }
  // 'start' and anything else: on the strip, engine idling, title screen.
  return { screen: 'title', view: 'cockpit' };
}
