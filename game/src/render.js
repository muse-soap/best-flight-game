// The renderer: a voxel-space heightfield painter (the classic Comanche
// trick) for the terrain, perspective projection for everything that stands
// on it — rings, town buildings, clouds, and the aircraft itself in chase
// view. The world is painted onto an offscreen canvas which is then rolled
// by the plane's bank angle, so the horizon tilts and the cockpit does not.

import { FOCAL, GRID_CELL, GRID_SIZE, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { clamp } from './random.js';

const W = VIEW_WIDTH;
const H = VIEW_HEIGHT;
const MAX_DISTANCE = 3900;
const COLUMN_STEP = 2;
const FOG_COLOUR = [203, 216, 229];
const SUN_AZIMUTH = 3.97; // from the south-west
const SUN_ELEVATION = 0.46;

/** Wrap an angle into [-PI, PI]. */
function wrapAngle(a) {
  let d = a % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** A soft cloud puff sprite: a radial-gradient blob, squashed flat. */
function makeCloudSprite(rgb) {
  const sprite = document.createElement('canvas');
  sprite.width = 256;
  sprite.height = 128;
  const ctx = sprite.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 64, 6, 128, 64, 120);
  gradient.addColorStop(0, `rgba(${rgb},0.95)`);
  gradient.addColorStop(0.55, `rgba(${rgb},0.55)`);
  gradient.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = gradient;
  ctx.save();
  ctx.translate(128, 64);
  ctx.scale(1, 0.5);
  ctx.translate(-128, -64);
  ctx.fillRect(0, -64, 256, 256);
  ctx.restore();
  return sprite;
}

/** A pre-rendered soft sun glow sprite, drawn where the sun sits. */
function makeSunSprite() {
  const sprite = document.createElement('canvas');
  sprite.width = 256;
  sprite.height = 256;
  const ctx = sprite.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  gradient.addColorStop(0, 'rgba(255,244,214,0.95)');
  gradient.addColorStop(0.18, 'rgba(255,226,160,0.55)');
  gradient.addColorStop(0.55, 'rgba(255,205,120,0.16)');
  gradient.addColorStop(1, 'rgba(255,205,120,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  return sprite;
}

/**
 * Create the renderer bound to a canvas. draw() takes the whole frame state
 * (world, plane, view, time) and paints one frame; nextRingScreen is left
 * updated with the next ring's screen position for the HUD marker.
 */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const worldCanvas = document.createElement('canvas');
  worldCanvas.width = W;
  worldCanvas.height = H;
  const wctx = worldCanvas.getContext('2d');
  const sunSprite = makeSunSprite();
  const cloudSprite = makeCloudSprite('255,255,255');
  const cloudShadeSprite = makeCloudSprite('186,200,214');
  const renderer = { nextRingScreen: null, draw };
  return renderer;

  /** The camera for this frame: eye at the pilot's head, or behind the tail. */
  function computeCamera(plane, view) {
    if (view === 'chase') {
      const back = 34;
      const fx = Math.sin(plane.heading);
      const fz = -Math.cos(plane.heading);
      return {
        x: plane.x - fx * back,
        z: plane.z - fz * back,
        alt: plane.alt + 9.5,
        heading: plane.heading,
        // Tilted down a little, so the aircraft sits in frame, not under it.
        pitch: plane.pitch * 0.6 - 0.16,
        roll: plane.roll * 0.8,
      };
    }
    return {
      x: plane.x, z: plane.z, alt: plane.alt + 2.1,
      heading: plane.heading, pitch: plane.pitch, roll: plane.roll,
    };
  }

  /** Project a world point into screen space for this camera, or null behind. */
  function project(cam, horizon, wx, wy, wz) {
    const dx = wx - cam.x;
    const dz = wz - cam.z;
    const sinH = Math.sin(cam.heading);
    const cosH = Math.cos(cam.heading);
    const fwd = dx * sinH - dz * cosH;
    if (fwd < 6) return null;
    const rgt = dx * cosH + dz * sinH;
    return {
      x: W / 2 + (rgt * FOCAL) / fwd,
      y: horizon + ((cam.alt - wy) * FOCAL) / fwd,
      scale: FOCAL / fwd,
      distance: fwd,
    };
  }

  function drawSky(cam, horizon) {
    const gradient = wctx.createLinearGradient(0, 0, 0, H);
    gradient.addColorStop(0, '#2c63a8');
    gradient.addColorStop(0.42, '#7db1dd');
    gradient.addColorStop(0.62, '#cfe2ef');
    gradient.addColorStop(0.75, '#e9e4d2');
    gradient.addColorStop(1, '#8fa5b5');
    wctx.fillStyle = gradient;
    wctx.fillRect(0, 0, W, H);
    // The sun, when it is anywhere near the view direction.
    const rel = wrapAngle(SUN_AZIMUTH - cam.heading);
    if (Math.abs(rel) < 1.15) {
      const sx = W / 2 + Math.tan(rel) * FOCAL;
      const sy = horizon - Math.tan(SUN_ELEVATION) * FOCAL * 0.62;
      wctx.drawImage(sunSprite, sx - 150, sy - 150, 300, 300);
    }
  }

  function drawClouds(world, cam, horizon, time) {
    const sorted = world.clouds
      .map((cloud) => ({ cloud, d: Math.hypot(cloud.x - cam.x, cloud.z - cam.z) }))
      .sort((a, b) => b.d - a.d);
    for (const { cloud } of sorted) {
      const centre = project(cam, horizon, cloud.x, cloud.alt, cloud.z);
      if (!centre || centre.distance > 5200) continue;
      for (let k = 0; k < cloud.puffs; k += 1) {
        const ox = Math.sin(cloud.phase + k * 2.13) * cloud.radius * 0.5;
        const oz = Math.cos(cloud.phase * 1.7 + k * 1.71) * cloud.radius * 0.3;
        const lift = Math.abs(Math.sin(k * 3.3 + cloud.phase)) * 16;
        const p = project(cam, horizon, cloud.x + ox, cloud.alt + lift, cloud.z + oz);
        if (!p) continue;
        const rx = cloud.radius * p.scale * (0.55 + 0.13 * Math.sin(k * 2.7 + cloud.phase));
        const ry = rx * 0.36;
        wctx.globalAlpha = 0.5;
        wctx.drawImage(cloudShadeSprite, p.x - rx, p.y - ry * 0.4, rx * 2, ry * 2);
        wctx.globalAlpha = 0.92;
        wctx.drawImage(cloudSprite, p.x - rx, p.y - ry, rx * 2, ry * 2);
        wctx.globalAlpha = 1;
      }
    }
  }

  function drawTerrain(world, cam, horizon, time) {
    const heights = world.heights;
    const colours = world.colours;
    let lastStyle = '';
    // Bilinear samplers over the height and colour grids: nearest-neighbour
    // sampling bands badly at grazing angles, smooth sampling does not.
    const sampleHeight = (px, pz) => {
      const gx = clamp(px / GRID_CELL - 0.5, 0, GRID_SIZE - 1.001);
      const gz = clamp(pz / GRID_CELL - 0.5, 0, GRID_SIZE - 1.001);
      const i = gx | 0;
      const j = gz | 0;
      const fx = gx - i;
      const fz = gz - j;
      const a = heights[j * GRID_SIZE + i];
      const b = heights[j * GRID_SIZE + i + 1];
      const c = heights[(j + 1) * GRID_SIZE + i];
      const d2 = heights[(j + 1) * GRID_SIZE + i + 1];
      return (a + (b - a) * fx) * (1 - fz) + (c + (d2 - c) * fx) * fz;
    };
    const sampleColour = (px, pz, out) => {
      const gx = clamp(px / GRID_CELL - 0.5, 0, GRID_SIZE - 1.001);
      const gz = clamp(pz / GRID_CELL - 0.5, 0, GRID_SIZE - 1.001);
      const i = gx | 0;
      const j = gz | 0;
      const fx = gx - i;
      const fz = gz - j;
      const w00 = (1 - fx) * (1 - fz);
      const w10 = fx * (1 - fz);
      const w01 = (1 - fx) * fz;
      const w11 = fx * fz;
      const p00 = colours[j * GRID_SIZE + i];
      const p10 = colours[j * GRID_SIZE + i + 1];
      const p01 = colours[(j + 1) * GRID_SIZE + i];
      const p11 = colours[(j + 1) * GRID_SIZE + i + 1];
      out[0] = ((p00 >> 16) & 255) * w00 + ((p10 >> 16) & 255) * w10 + ((p01 >> 16) & 255) * w01 + ((p11 >> 16) & 255) * w11;
      out[1] = ((p00 >> 8) & 255) * w00 + ((p10 >> 8) & 255) * w10 + ((p01 >> 8) & 255) * w01 + ((p11 >> 8) & 255) * w11;
      out[2] = (p00 & 255) * w00 + (p10 & 255) * w10 + (p01 & 255) * w01 + (p11 & 255) * w11;
    };
    const rgb = [0, 0, 0];
    for (let sx = 0; sx < W; sx += COLUMN_STEP) {
      const rayOffset = Math.atan2(sx - W / 2, FOCAL);
      const dir = cam.heading + rayOffset;
      const dirX = Math.sin(dir);
      const dirZ = -Math.cos(dir);
      const flat = Math.cos(rayOffset);
      let yBuffer = H + 40;
      // A per-column ray offset breaks the regular stepping into fine grain.
      let d = 6 + ((sx * 2654435761) % 100) / 100 * 3;
      while (d < MAX_DISTANCE) {
        const plan = d / flat;
        const px = cam.x + dirX * plan;
        const pz = cam.z + dirZ * plan;
        if (px >= 0 && px < 10240 && pz >= 0 && pz < 10240) {
          const raw = sampleHeight(px, pz);
          const h = raw < 0 ? 0 : raw;
          const y = horizon + ((cam.alt - h) * FOCAL) / d;
          if (y < yBuffer) {
            sampleColour(px, pz, rgb);
            let r = rgb[0];
            let g = rgb[1];
            let b = rgb[2];
            if (raw < 0.25) { // open water catches the light
              const shimmer = Math.sin(time * 1.4 + (px + pz) * 0.013) * 7;
              b = clamp(b + shimmer + 6, 0, 255);
              g = clamp(g + shimmer * 0.5, 0, 255);
            }
            const fog = Math.pow(Math.min(1, d / MAX_DISTANCE), 1.55) * 0.88;
            if (fog > 0.02) {
              r += (FOG_COLOUR[0] - r) * fog;
              g += (FOG_COLOUR[1] - g) * fog;
              b += (FOG_COLOUR[2] - b) * fog;
            }
            // Colours quantised to steps of 4: neighbouring segments often
            // share a style, and the canvas skips redundant fill changes.
            const style = `rgb(${(r & ~3) | 0},${(g & ~3) | 0},${(b & ~3) | 0})`;
            if (style !== lastStyle) {
              wctx.fillStyle = style;
              lastStyle = style;
            }
            wctx.fillRect(sx, y, COLUMN_STEP, yBuffer - y);
            yBuffer = y;
            if (yBuffer <= -20) break;
          }
        }
        d += Math.max(2.2, d * 0.014);
      }
    }
    // A haze band melts the far terrain into the sky.
    const haze = wctx.createLinearGradient(0, horizon - 26, 0, horizon + 30);
    haze.addColorStop(0, 'rgba(216,226,236,0)');
    haze.addColorStop(0.5, 'rgba(216,226,236,0.35)');
    haze.addColorStop(1, 'rgba(216,226,236,0)');
    wctx.fillStyle = haze;
    wctx.fillRect(0, horizon - 26, W, 56);
  }

  function drawBuildings(world, cam, horizon) {
    const list = [];
    for (const building of world.buildings) {
      const centre = project(cam, horizon, building.x, 0, building.z);
      if (centre && centre.distance < 3600) list.push({ building, distance: centre.distance });
    }
    list.sort((a, b) => b.distance - a.distance);
    for (const { building } of list) {
      const ground = world.groundLevel(building.x, building.z);
      const top = ground + building.height;
      const hw = building.w / 2;
      const hd = building.d / 2;
      const corners = [
        [building.x - hw, building.z - hd], [building.x + hw, building.z - hd],
        [building.x + hw, building.z + hd], [building.x - hw, building.z + hd],
      ].map(([x, z]) => ({
        base: project(cam, horizon, x, ground, z),
        top: project(cam, horizon, x, top, z),
      }));
      if (corners.some((c) => !c.base || !c.top)) continue;
      const camSideX = cam.x < building.x ? 1 : -1;
      const camSideZ = cam.z < building.z ? 1 : -1;
      const faces = [
        { pts: [0, 1], shade: camSideZ > 0 ? '#8f8a80' : null }, // north face, seen when camera is north
        { pts: [2, 3], shade: camSideZ < 0 ? '#7c766c' : null }, // south face
        { pts: [1, 2], shade: camSideX < 0 ? '#98928a' : null }, // east face
        { pts: [3, 0], shade: camSideX > 0 ? '#847e74' : null }, // west face
      ];
      for (const face of faces) {
        if (!face.shade) continue;
        const [a, b] = face.pts;
        wctx.fillStyle = face.shade;
        wctx.beginPath();
        wctx.moveTo(corners[a].base.x, corners[a].base.y);
        wctx.lineTo(corners[b].base.x, corners[b].base.y);
        wctx.lineTo(corners[b].top.x, corners[b].top.y);
        wctx.lineTo(corners[a].top.x, corners[a].top.y);
        wctx.closePath();
        wctx.fill();
      }
      wctx.fillStyle = building.roof;
      wctx.beginPath();
      wctx.moveTo(corners[0].top.x, corners[0].top.y);
      for (let k = 1; k < 4; k += 1) wctx.lineTo(corners[k].top.x, corners[k].top.y);
      wctx.closePath();
      wctx.fill();
    }
  }

  function drawRings(world, cam, horizon, plane, time) {
    renderer.nextRingScreen = null;
    for (let i = world.rings.length - 1; i >= 0; i -= 1) {
      const ring = world.rings[i];
      if (i < plane.ringsPassed) continue;
      const centre = project(cam, horizon, ring.x, ring.alt, ring.z);
      if (!centre || centre.distance > 5200) continue;
      const isNext = i === plane.ringsPassed;
      if (isNext) renderer.nextRingScreen = { x: centre.x, y: centre.y, distance: centre.distance };
      const points = [];
      for (let k = 0; k <= 28; k += 1) {
        const t = (k / 28) * Math.PI * 2;
        const p = project(
          cam, horizon,
          ring.x + Math.cos(t) * ring.radius * ring.ux,
          ring.alt + Math.sin(t) * ring.radius,
          ring.z + Math.cos(t) * ring.radius * ring.uz,
        );
        if (!p) { points.length = 0; break; }
        points.push(p);
      }
      if (!points.length) continue;
      wctx.beginPath();
      wctx.moveTo(points[0].x, points[0].y);
      for (let k = 1; k < points.length; k += 1) wctx.lineTo(points[k].x, points[k].y);
      wctx.closePath();
      if (isNext) {
        const pulse = 0.75 + 0.25 * Math.sin(time * 4);
        wctx.fillStyle = `rgba(255,179,64,${0.05 * pulse})`;
        wctx.fill();
        wctx.strokeStyle = `rgba(255,${Math.round(170 + 40 * pulse)},64,0.98)`;
        wctx.lineWidth = clamp(1400 / centre.distance, 2.5, 9);
        wctx.shadowColor = 'rgba(255,170,40,0.9)';
        wctx.shadowBlur = 16;
      } else {
        wctx.strokeStyle = 'rgba(96,205,255,0.66)';
        wctx.lineWidth = clamp(900 / centre.distance, 1.2, 4.5);
        wctx.shadowBlur = 0;
      }
      wctx.stroke();
      wctx.shadowBlur = 0;
    }
  }

  /** The aircraft, drawn as a small shaded low-poly model in chase view. */
  function drawAircraft(cam, horizon, plane, time) {
    const sinH = Math.sin(plane.heading);
    const cosH = Math.cos(plane.heading);
    const cosP = Math.cos(plane.pitch);
    const sinP = Math.sin(plane.pitch);
    const forward = [sinH * cosP, sinP, -cosH * cosP];
    const right0 = [cosH, 0, sinH];
    const up0 = [-sinH * sinP, cosP, cosH * sinP];
    const cosR = Math.cos(plane.roll);
    const sinR = Math.sin(plane.roll);
    const right = right0.map((v, k) => v * cosR - up0[k] * sinR);
    const up = right0.map((v, k) => v * sinR + up0[k] * cosR);
    const place = (lx, ly, lz) => project(
      cam, horizon,
      plane.x + right[0] * lx + up[0] * ly - forward[0] * lz,
      plane.alt + right[1] * lx + up[1] * ly - forward[1] * lz,
      plane.z + right[2] * lx + up[2] * ly - forward[2] * lz,
    );
    // Local model: x right, y up, z aft; the nose is at z = -9.
    const V = {
      nose: [0, 0, -9], noseRing: [0, 0.1, -5.5], midTop: [0, 1.05, 0.5], midBot: [0, -0.75, 0.5],
      tailTop: [0, 0.75, 6.8], tailBot: [0, -0.1, 6.8],
      midL: [-1.05, 0.15, 0.5], midR: [1.05, 0.15, 0.5],
      wingL: [-8.6, -0.05, 1.6], wingR: [8.6, -0.05, 1.6], wingLIn: [-0.9, -0.05, 2.1], wingRIn: [0.9, -0.05, 2.1],
      wingLBack: [-8.6, -0.05, -0.7], wingRBack: [8.6, -0.05, -0.7],
      tailL: [-3.3, 0.62, 7.0], tailR: [3.3, 0.62, 7.0], tailLIn: [-0.4, 0.62, 7.3], tailRIn: [0.4, 0.62, 7.3],
      finTop: [0, 3.1, 6.9], finBase: [0, 0.7, 5.6],
      canopyL: [-0.56, 1.3, -2.5], canopyR: [0.56, 1.3, -2.5], canopyLB: [-0.52, 1.32, 0.7], canopyRB: [0.52, 1.32, 0.7],
    };
    const faces = [
      { pts: ['nose', 'noseRing', 'midTop'], colour: '#efe9da' },
      { pts: ['nose', 'midBot', 'noseRing'], colour: '#cfc7b4' },
      { pts: ['noseRing', 'midL', 'midTop'], colour: '#e2dbc9' },
      { pts: ['noseRing', 'midTop', 'midR'], colour: '#e8e1cf' },
      { pts: ['midTop', 'midL', 'tailTop'], colour: '#ded6c2' },
      { pts: ['midTop', 'tailTop', 'midR'], colour: '#e6dfcd' },
      { pts: ['midL', 'midBot', 'tailBot', 'tailTop'], colour: '#c9c0aa' },
      { pts: ['midR', 'tailTop', 'tailBot', 'midBot'], colour: '#c2b9a2' },
      { pts: ['wingLIn', 'wingL', 'wingLBack'], colour: '#c8402c' },
      { pts: ['wingLIn', 'wingLBack', 'midL'], colour: '#d84a34' },
      { pts: ['wingRIn', 'wingRBack', 'wingR'], colour: '#c8402c' },
      { pts: ['wingRIn', 'midR', 'wingRBack'], colour: '#d84a34' },
      { pts: ['tailLIn', 'tailL', 'tailR', 'tailRIn'], colour: '#d84a34' },
      { pts: ['finBase', 'finTop', 'tailTop'], colour: '#c8402c' },
      { pts: ['canopyL', 'canopyR', 'canopyRB', 'canopyLB'], colour: '#22384c' },
    ];
    const drawn = [];
    for (const face of faces) {
      const projected = face.pts.map((name) => place(...V[name]));
      if (projected.some((p) => !p)) continue;
      const avg = projected.reduce((sum, p) => sum + p.distance, 0) / projected.length;
      drawn.push({ projected, colour: face.colour, avg });
    }
    drawn.sort((a, b) => b.avg - a.avg);
    for (const face of drawn) {
      wctx.fillStyle = face.colour;
      wctx.beginPath();
      wctx.moveTo(face.projected[0].x, face.projected[0].y);
      for (let k = 1; k < face.projected.length; k += 1) wctx.lineTo(face.projected[k].x, face.projected[k].y);
      wctx.closePath();
      wctx.fill();
    }
    // The propeller: a blurred disc and a spinner cone at the nose. From
    // behind, the disc faces the camera, so it draws nearly round.
    const nose = place(0, 0, -9.4);
    if (nose) {
      const r = 2.0 * nose.scale;
      wctx.fillStyle = 'rgba(30,30,34,0.30)';
      wctx.beginPath();
      wctx.ellipse(nose.x, nose.y, r * 0.88, r * 0.74, 0, 0, Math.PI * 2);
      wctx.fill();
      wctx.fillStyle = '#8c2f22';
      wctx.beginPath();
      wctx.arc(nose.x, nose.y, Math.max(1.6, r * 0.16), 0, Math.PI * 2);
      wctx.fill();
    }
  }

  /** Paint one whole frame: world layer first, rolled, onto the main canvas. */
  function draw({ world, plane, view, time }) {
    const cam = computeCamera(plane, view);
    const horizon = H * 0.52 + cam.pitch * FOCAL * 0.9;
    wctx.clearRect(0, 0, W, H);
    drawSky(cam, horizon);
    drawClouds(world, cam, horizon, time);
    drawTerrain(world, cam, horizon, time);
    drawBuildings(world, cam, horizon);
    drawRings(world, cam, horizon, plane, time);
    if (view === 'chase') drawAircraft(cam, horizon, plane, time);

    // The main canvas keeps an unrolled sky behind the rolled world, so the
    // corners a hard bank exposes still read as sky.
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#2c63a8');
    sky.addColorStop(0.55, '#9dc2e2');
    sky.addColorStop(1, '#d7e4ee');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-cam.roll * 0.7);
    ctx.scale(1.3, 1.3);
    ctx.drawImage(worldCanvas, -W / 2, -H / 2);
    ctx.restore();
  }
}
