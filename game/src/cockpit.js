// The cockpit: windshield frame, nose cowl, and a panel of backlit steam
// gauges drawn fresh every frame from the plane's state — attitude
// indicator, airspeed, altimeter, heading card, vertical speed, throttle
// and fuel, plus the stall and low-fuel warning lamps. Instruments that
// look flown rather than drawn: bezels, glass glare, needles with tails.

import { PLANE, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { clamp } from './random.js';

const W = VIEW_WIDTH;
const H = VIEW_HEIGHT;
const KNOTS = 1.944;
const FEET = 3.281;

/** One gauge bezel: a dark ring, a lit face and a hint of glass. */
function gaugeFace(ctx, x, y, r) {
  const bezel = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.2, x, y, r);
  bezel.addColorStop(0, '#4a4d52');
  bezel.addColorStop(0.8, '#26282c');
  bezel.addColorStop(1, '#101114');
  ctx.fillStyle = bezel;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0d1013';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.88, 0, Math.PI * 2);
  ctx.fill();
}

/** A needle pivoting at (x, y); angle 0 is straight up, clockwise positive. */
function needle(ctx, x, y, angle, length, colour = '#f3ead2', width = 3) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - Math.sin(angle) * length * 0.22, y + Math.cos(angle) * length * 0.22);
  ctx.lineTo(x + Math.sin(angle) * length, y - Math.cos(angle) * length);
  ctx.stroke();
  ctx.fillStyle = '#d8d2c0';
  ctx.beginPath();
  ctx.arc(x, y, width * 1.5, 0, Math.PI * 2);
  ctx.fill();
}

/** Tick marks and numerals around a dial. labels: [value, text] pairs. */
function dialTicks(ctx, x, y, r, min, max, startAngle, sweep, step, labels) {
  ctx.fillStyle = '#e8e2cf';
  ctx.strokeStyle = '#e8e2cf';
  ctx.font = `600 ${Math.round(r * 0.21)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let v = min; v <= max + 0.001; v += step) {
    const a = startAngle + ((v - min) / (max - min)) * sweep;
    const inner = r * 0.78;
    const outer = r * 0.86;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.sin(a) * inner, y - Math.cos(a) * inner);
    ctx.lineTo(x + Math.sin(a) * outer, y - Math.cos(a) * outer);
    ctx.stroke();
  }
  for (const [v, text] of labels) {
    const a = startAngle + ((v - min) / (max - min)) * sweep;
    ctx.fillText(text, x + Math.sin(a) * r * 0.6, y - Math.cos(a) * r * 0.6);
  }
}

/** A coloured arc segment on a dial, in value space. */
function dialArc(ctx, x, y, r, min, max, startAngle, sweep, from, to, colour, width) {
  const a0 = startAngle + ((from - min) / (max - min)) * sweep - Math.PI / 2;
  const a1 = startAngle + ((to - min) / (max - min)) * sweep - Math.PI / 2;
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.83, a0, a1);
  ctx.stroke();
}

/** Small cream label under a gauge. */
function gaugeLabel(ctx, x, y, r, text) {
  ctx.fillStyle = '#b9bfae';
  ctx.font = `600 ${Math.round(r * 0.17)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + r * 0.62);
}

function drawAttitude(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.86, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = clamp(plane.pitch, -0.6, 0.6) * r * 1.15;
  ctx.fillStyle = '#3d74b8';
  ctx.fillRect(-r, -r * 2 + pitchPx, r * 2, r * 2);
  ctx.fillStyle = '#77572f';
  ctx.fillRect(-r, pitchPx, r * 2, r * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, pitchPx);
  ctx.lineTo(r, pitchPx);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1.5;
  for (const deg of [-20, -10, 10, 20]) {
    const ly = pitchPx + deg * r * 0.045;
    const half = deg % 20 === 0 ? r * 0.3 : r * 0.18;
    ctx.beginPath();
    ctx.moveTo(-half, ly);
    ctx.lineTo(half, ly);
    ctx.stroke();
  }
  ctx.restore();
  // The fixed aircraft symbol and the roll pointer.
  ctx.strokeStyle = '#ffb340';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.52, y);
  ctx.lineTo(x - r * 0.16, y);
  ctx.lineTo(x - r * 0.08, y + r * 0.12);
  ctx.moveTo(x + r * 0.52, y);
  ctx.lineTo(x + r * 0.16, y);
  ctx.lineTo(x + r * 0.08, y + r * 0.12);
  ctx.stroke();
  ctx.fillStyle = '#ffb340';
  ctx.beginPath();
  ctx.arc(x, y, 3.5, 0, Math.PI * 2);
  ctx.fill();
  const pointer = -plane.roll;
  ctx.fillStyle = '#f3ead2';
  ctx.beginPath();
  ctx.moveTo(x + Math.sin(pointer) * r * 0.78, y - Math.cos(pointer) * r * 0.78);
  ctx.lineTo(x + Math.sin(pointer - 0.12) * r * 0.64, y - Math.cos(pointer - 0.12) * r * 0.64);
  ctx.lineTo(x + Math.sin(pointer + 0.12) * r * 0.64, y - Math.cos(pointer + 0.12) * r * 0.64);
  ctx.closePath();
  ctx.fill();
  gaugeLabel(ctx, x, y, r, 'ATTITUDE');
}

function drawAirspeed(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r);
  const start = -Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  dialArc(ctx, x, y, r, 0, 180, start, sweep, 45, 125, '#57b25e', 4);
  dialArc(ctx, x, y, r, 0, 180, start, sweep, 125, 155, '#e3b93c', 4);
  dialArc(ctx, x, y, r, 0, 180, start, sweep, 168, 172, '#d84a34', 5);
  dialTicks(ctx, x, y, r, 0, 180, start, sweep, 20, [[0, '0'], [40, '40'], [80, '80'], [120, '120'], [160, '160']]);
  needle(ctx, x, y, start + (clamp(plane.speed * KNOTS, 0, 180) / 180) * sweep, r * 0.74);
  gaugeLabel(ctx, x, y, r, 'AIRSPEED KT');
}

function drawAltimeter(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r);
  dialTicks(ctx, x, y, r, 0, 10, 0, Math.PI * 2, 1, [[0, '0'], [2, '2'], [4, '4'], [6, '6'], [8, '8']]);
  const feet = Math.max(0, plane.alt * FEET);
  needle(ctx, x, y, ((feet % 1000) / 1000) * Math.PI * 2, r * 0.72);
  needle(ctx, x, y, ((feet % 10000) / 10000) * Math.PI * 2, r * 0.5, '#9fb6c9', 4);
  ctx.fillStyle = '#05070a';
  ctx.fillRect(x - r * 0.34, y + r * 0.3, r * 0.68, r * 0.24);
  ctx.fillStyle = '#ffd98a';
  ctx.font = `700 ${Math.round(r * 0.21)}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${Math.round(feet)}`, x, y + r * 0.42);
  ctx.fillStyle = '#b9bfae';
  ctx.font = `600 ${Math.round(r * 0.15)}px system-ui, sans-serif`;
  ctx.fillText('ALT ×100 FT', x, y - r * 0.52);
}

function drawHeading(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r * 0.86, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#e8e2cf';
  ctx.font = `700 ${Math.round(r * 0.2)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const names = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  for (let deg = 0; deg < 360; deg += 30) {
    const a = (deg * Math.PI) / 180 - plane.heading;
    const label = names[deg] ?? `${deg / 10}`;
    ctx.fillText(label, x + Math.sin(a) * r * 0.55, y - Math.cos(a) * r * 0.55);
    ctx.strokeStyle = '#e8e2cf';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.sin(a) * r * 0.78, y - Math.cos(a) * r * 0.78);
    ctx.lineTo(x + Math.sin(a) * r * 0.85, y - Math.cos(a) * r * 0.85);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#ffb340';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.92);
  ctx.lineTo(x - 6, y - r * 0.74);
  ctx.lineTo(x + 6, y - r * 0.74);
  ctx.closePath();
  ctx.fill();
  const hdg = ((Math.round((plane.heading * 180) / Math.PI) % 360) + 360) % 360;
  ctx.fillStyle = '#05070a';
  ctx.fillRect(x - r * 0.33, y + r * 0.28, r * 0.66, r * 0.27);
  ctx.fillStyle = '#ffd98a';
  ctx.font = `700 ${Math.round(r * 0.22)}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(`${String(hdg).padStart(3, '0')}°`, x, y + r * 0.42);
  gaugeLabel(ctx, x, y, r, 'HEADING');
}

function drawVerticalSpeed(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r);
  const start = -Math.PI * 0.8;
  const sweep = Math.PI * 1.6;
  dialTicks(ctx, x, y, r, -20, 20, start, sweep, 10, [[0, '0']]);
  const fpm100 = clamp((plane.verticalSpeed * FEET * 60) / 100, -20, 20);
  needle(ctx, x, y, start + ((fpm100 + 20) / 40) * sweep, r * 0.7);
  gaugeLabel(ctx, x, y, r, 'VERT FT/MIN');
}

function drawThrottle(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r);
  const start = -Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  dialTicks(ctx, x, y, r, 0, 100, start, sweep, 25, [[0, '0'], [50, '50'], [100, '%']]);
  needle(ctx, x, y, start + plane.throttle * sweep, r * 0.7, '#ffb340');
  gaugeLabel(ctx, x, y, r, 'THROTTLE');
}

function drawFuel(ctx, x, y, r, plane) {
  gaugeFace(ctx, x, y, r);
  const start = -Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  dialArc(ctx, x, y, r, 0, PLANE.startFuel, start, sweep, 0, 26, '#d84a34', 4);
  dialTicks(ctx, x, y, r, 0, PLANE.startFuel, start, sweep, PLANE.startFuel / 2, [[0, 'E'], [PLANE.startFuel, 'F']]);
  needle(ctx, x, y, start + (plane.fuel / PLANE.startFuel) * sweep, r * 0.7, '#ffd98a');
  gaugeLabel(ctx, x, y, r, 'FUEL');
}

/** A warning lamp: lit bright with a glow, or dark glass when off. */
function drawLamp(ctx, x, y, w, h, text, lit, colour, time) {
  const flash = lit && (colour === '#e5484d' ? Math.sin(time * 9) > -0.2 : true);
  ctx.fillStyle = '#101114';
  ctx.beginPath();
  ctx.roundRect(x - w / 2 - 3, y - h / 2 - 3, w + 6, h + 6, 7);
  ctx.fill();
  ctx.fillStyle = flash ? colour : '#2a2c30';
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, 5);
  ctx.fill();
  if (flash) {
    ctx.shadowColor = colour;
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = flash ? '#ffffff' : '#6a6e66';
  ctx.font = `700 ${Math.round(h * 0.52)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
}

/**
 * Paint the whole cockpit over the world view: frame, cowl, panel, gauges.
 * Only used in cockpit view; the chase view flies without it.
 */
export function drawCockpit(ctx, plane, time) {
  // The nose cowl, low in the windshield, with the propeller's blur above it.
  const propAlpha = 0.04 + plane.throttle * 0.07;
  ctx.fillStyle = `rgba(24,24,28,${propAlpha})`;
  ctx.beginPath();
  ctx.ellipse(W / 2, 452, 118, 54, 0, 0, Math.PI * 2);
  ctx.fill();
  const cowl = ctx.createLinearGradient(0, 436, 0, 520);
  cowl.addColorStop(0, '#565d63');
  cowl.addColorStop(0.35, '#33373c');
  cowl.addColorStop(1, '#1d1f22');
  ctx.fillStyle = cowl;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 178, 516);
  ctx.quadraticCurveTo(W / 2, 440, W / 2 + 178, 516);
  ctx.lineTo(W / 2 + 178, 542);
  ctx.lineTo(W / 2 - 178, 542);
  ctx.closePath();
  ctx.fill();

  // The dashboard: a leather panel with a curved glareshield lip.
  const panel = ctx.createLinearGradient(0, 440, 0, H);
  panel.addColorStop(0, '#33343a');
  panel.addColorStop(0.12, '#232429');
  panel.addColorStop(1, '#131316');
  ctx.fillStyle = panel;
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, 512);
  ctx.quadraticCurveTo(W / 2, 428, W, 512);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,150,0.20)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 512);
  ctx.quadraticCurveTo(W / 2, 428, W, 512);
  ctx.stroke();

  // Windshield pillars and the top frame.
  const frame = ctx.createLinearGradient(0, 0, 0, 520);
  frame.addColorStop(0, '#2b2d31');
  frame.addColorStop(1, '#17181b');
  ctx.fillStyle = frame;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(108, 0);
  ctx.lineTo(272, 498);
  ctx.lineTo(182, 518);
  ctx.lineTo(0, 302);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, 0);
  ctx.lineTo(W - 108, 0);
  ctx.lineTo(W - 272, 498);
  ctx.lineTo(W - 182, 518);
  ctx.lineTo(W, 302);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(0, 0, W, 30);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(0, 30, W, 5);

  // Panel screws.
  ctx.fillStyle = '#55585e';
  for (const [sx, sy] of [[36, 690], [1244, 690], [36, 545], [1244, 545]]) {
    ctx.beginPath();
    ctx.arc(sx, sy, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  drawLamp(ctx, 566, 474, 92, 26, 'STALL', plane.stalled, '#e5484d', time);
  drawLamp(ctx, 714, 474, 92, 26, 'FUEL LOW', plane.fuel < 26, '#e3a008', time);

  drawAirspeed(ctx, 185, 592, 64, plane);
  drawAttitude(ctx, 408, 596, 82, plane);
  drawHeading(ctx, 640, 606, 64, plane);
  drawAltimeter(ctx, 872, 596, 82, plane);
  drawVerticalSpeed(ctx, 1092, 552, 47, plane);
  drawThrottle(ctx, 1008, 658, 41, plane);
  drawFuel(ctx, 1176, 658, 41, plane);
}
