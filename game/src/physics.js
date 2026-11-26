// The flight model: an arcade model with real teeth. Throttle makes speed,
// speed and pitch make climb, bank makes the turn — and below the stall
// speed the wing lets go, the nose drops and the ground comes up. It also
// watches the ring course, the mission clock and the fuel tank, and decides
// how a sortie ends: finished, crashed, or out of time and fuel.

import { PLANE, RING_BASE_POINTS, RING_CENTRE_BONUS } from './config.js';
import { RUNWAY, START_POSE } from './world.js';
import { clamp, lerp } from './random.js';

export const EVENT_RING = 1;
export const EVENT_CRASH = 2;
export const EVENT_FINISH = 4;
export const EVENT_OUT_OF_TIME = 8;
export const EVENT_TOUCHDOWN = 16;

/** A fresh plane on the runway, engine idling, clock and tank full. */
export function createPlane() {
  return {
    x: START_POSE.x,
    z: START_POSE.z,
    alt: RUNWAY.elevation,
    heading: START_POSE.heading,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    grounded: true,
    stalled: false,
    fuel: PLANE.startFuel,
    timeLeft: PLANE.startTime,
    elapsed: 0,
    ringsPassed: 0,
    score: 0,
    lastRingPoints: 0,
    lastRingCentre: 0,
    verticalSpeed: 0,
    finished: false,
    crashed: false,
    crashReason: '',
    outOfTime: false,
  };
}

/** Signed smallest difference between two headings, in radians. */
export function headingDelta(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Does the segment from the previous position to this one thread the ring? */
function crossedRing(plane, prev, ring) {
  const before = (prev.x - ring.x) * ring.nx + (prev.z - ring.z) * ring.nz;
  const now = (plane.x - ring.x) * ring.nx + (plane.z - ring.z) * ring.nz;
  if (before >= 0 || now < 0) return -1; // only count flying through, front to back
  const t = before / (before - now);
  const crossX = lerp(prev.x, plane.x, t);
  const crossZ = lerp(prev.z, plane.z, t);
  const crossAlt = lerp(prev.alt, plane.alt, t);
  const offCentre = Math.hypot(crossX - ring.x, crossZ - ring.z, crossAlt - ring.alt);
  return offCentre <= ring.radius ? offCentre : -1;
}

/**
 * Advance the plane one step. `controls` carries pitchInput and rollInput in
 * [-1, 1] and throttleDelta; the plane's own throttle is sticky. Returns the
 * bitmask of EVENT_* that happened this step.
 */
export function stepPlane(plane, world, controls, dt) {
  if (plane.finished || plane.crashed) return 0;
  let events = 0;
  const prev = { x: plane.x, z: plane.z, alt: plane.alt };

  plane.throttle = clamp(plane.throttle + controls.throttleDelta, 0, 1);
  if (plane.fuel <= 0) plane.throttle = 0;

  // Attitude chases the pilot's targets; a stall drags the nose down.
  const pitchTarget = controls.pitchInput * (controls.pitchInput > 0 ? PLANE.maxPitch : -PLANE.minPitch);
  const rollTarget = controls.rollInput * PLANE.maxRoll;
  plane.pitch += clamp(pitchTarget - plane.pitch, -1.7 * dt, 1.7 * dt);
  plane.roll += clamp(rollTarget - plane.roll, -2.4 * dt, 2.4 * dt);
  plane.stalled = !plane.grounded && plane.speed < PLANE.stallSpeed;
  if (plane.stalled) plane.pitch = Math.max(-0.5, plane.pitch - 0.55 * dt);

  // Speed: thrust against drag, and climbing trades speed for height.
  const thrust = plane.throttle * (8.2 - plane.speed * 0.052);
  const drag = 0.0016 * plane.speed * plane.speed + (plane.grounded ? 0.35 : 0);
  const gravityTrade = plane.grounded ? 0 : Math.sin(plane.pitch) * 5.4;
  plane.speed = clamp(plane.speed + (thrust - drag - gravityTrade) * dt, 0, PLANE.maxSpeed);

  // The turn: banked lift pulls the nose around, slower when fast.
  if (!plane.grounded) {
    plane.heading += (9.8 * Math.tan(plane.roll) / Math.max(plane.speed, 20)) * dt;
  } else if (plane.speed > 4) {
    plane.heading += controls.rollInput * 0.25 * dt; // a little steering on the roll-out
  }

  // Move along the nose.
  const forwardX = Math.sin(plane.heading);
  const forwardZ = -Math.cos(plane.heading);
  plane.x += forwardX * plane.speed * dt;
  plane.z += forwardZ * plane.speed * dt;
  plane.x = clamp(plane.x, 60, 10180);
  plane.z = clamp(plane.z, 60, 10180);

  const ground = world.groundLevel(plane.x, plane.z);
  if (plane.grounded) {
    plane.alt = ground;
    plane.verticalSpeed = 0;
    const canRotate = plane.speed > PLANE.rotateSpeed && world.isOnRunway(plane.x, plane.z);
    if (canRotate && plane.pitch > 0.1) {
      plane.grounded = false; // lifted off
      plane.alt = ground + 0.6;
    } else if (!world.isOnRunway(plane.x, plane.z) && plane.speed > 12) {
      plane.crashed = true;
      plane.crashReason = 'Ran off the strip and broke up on the rough ground.';
      return EVENT_CRASH;
    } else if (plane.z <= RUNWAY.zNorth + 4 && plane.speed > 12) {
      plane.crashed = true;
      plane.crashReason = 'Ran out of runway.';
      return EVENT_CRASH;
    }
  } else {
    let climb = Math.sin(plane.pitch) * plane.speed;
    if (plane.stalled) climb -= (PLANE.stallSpeed - plane.speed) * 0.55;
    plane.verticalSpeed = climb;
    plane.alt += climb * dt;

    // Buildings are solid: clip one and the sortie is over.
    if (plane.alt - ground < 62) {
      for (const building of world.buildings) {
        if (Math.abs(plane.x - building.x) < building.w / 2 && Math.abs(plane.z - building.z) < building.d / 2
          && plane.alt < ground + building.height) {
          plane.crashed = true;
          plane.crashReason = 'Clipped a rooftop over the town.';
          return EVENT_CRASH;
        }
      }
    }

    // Ground contact only counts when the plane is not climbing away —
    // the step after lift-off still sits within a whisker of the strip.
    if (plane.alt <= ground + 0.4 && plane.verticalSpeed < 1.0) {
      const gentle = plane.verticalSpeed > -3.2 && plane.speed < 42 && Math.abs(plane.roll) < 0.3;
      if (world.isOnRunway(plane.x, plane.z) && gentle && Math.abs(headingDelta(plane.heading, 0)) < 0.45) {
        plane.grounded = true;
        plane.alt = ground;
        events |= EVENT_TOUCHDOWN;
        if (plane.ringsPassed >= world.rings.length) {
          plane.finished = true;
          events |= EVENT_FINISH;
        }
      } else {
        plane.crashed = true;
        plane.alt = ground;
        plane.crashReason = ground <= 0.4 && world.heightAt(plane.x, plane.z) < 0
          ? 'Went into the bay. The mail got wet.'
          : 'Hit the ground away from the strip.';
        return events | EVENT_CRASH;
      }
    }
  }

  // The course: only the next ring counts, and only flown through its front.
  const ring = world.rings[plane.ringsPassed];
  if (ring && !plane.grounded) {
    const offCentre = crossedRing(plane, prev, ring);
    if (offCentre >= 0) {
      const centreBonus = Math.round(RING_CENTRE_BONUS * (1 - offCentre / ring.radius));
      plane.lastRingPoints = RING_BASE_POINTS + centreBonus;
      plane.lastRingCentre = offCentre;
      plane.score += plane.lastRingPoints;
      plane.ringsPassed += 1;
      plane.timeLeft = Math.min(PLANE.startTime, plane.timeLeft + PLANE.ringTimeBonus);
      events |= EVENT_RING;
      if (plane.ringsPassed >= world.rings.length) {
        plane.score += Math.round(plane.timeLeft) * 5 + Math.round(plane.fuel) * 10;
        plane.finished = true;
        events |= EVENT_FINISH;
      }
    }
  }

  // Clock and tank only run down in the air.
  if (!plane.grounded) {
    plane.elapsed += dt;
    plane.timeLeft -= dt;
    plane.fuel = Math.max(0, plane.fuel - (0.12 + plane.throttle * 0.38) * dt);
    if (plane.timeLeft <= 0 && !plane.finished) {
      plane.outOfTime = true;
      plane.finished = true;
      events |= EVENT_OUT_OF_TIME;
    }
  }
  return events;
}
