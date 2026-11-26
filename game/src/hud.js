// The heads-up display and the screens around the flying: the data strip
// (altitude, speed, heading, score, rings, clock, fuel), the marker that
// points at the next ring, the title screen with its controls legend, the
// pause veil and the results board that closes a sortie.

import { PLANE, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { clamp } from './random.js';

const W = VIEW_WIDTH;
const H = VIEW_HEIGHT;
const KNOTS = 1.944;
const FEET = 3.281;

/** m:ss for the mission clock. */
export function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** One labelled readout in the top strip. */
function readout(ctx, x, label, value, colour = '#eef3e6') {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#8fa3b8';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText(label, x, 13);
  ctx.fillStyle = colour;
  ctx.font = '700 19px ui-monospace, monospace';
  ctx.fillText(value, x, 31);
  return x + Math.max(52, value.length * 12 + 14);
}

/** The data strip across the top, plus warnings and the next-ring marker. */
export function drawHud(ctx, plane, marker, time) {
  ctx.fillStyle = 'rgba(8,12,16,0.55)';
  ctx.fillRect(0, 0, W, 46);
  ctx.fillStyle = 'rgba(255,179,64,0.5)';
  ctx.fillRect(0, 46, W, 1.5);
  const feet = Math.max(0, Math.round(plane.alt * FEET));
  const hdg = ((Math.round((plane.heading * 180) / Math.PI) % 360) + 360) % 360;
  let x = 18;
  x = readout(ctx, x, 'ALT FT', `${feet.toLocaleString('en-US')}`);
  x = readout(ctx, x, 'SPD KT', `${Math.round(plane.speed * KNOTS)}`);
  x = readout(ctx, x, 'HDG', `${String(hdg).padStart(3, '0')}°`);
  x = readout(ctx, x, 'THR', `${Math.round(plane.throttle * 100)}%`);
  const right = 1262;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8fa3b8';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText('SCORE', right, 13);
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 19px ui-monospace, monospace';
  ctx.fillText(`${plane.score.toLocaleString('en-US')}`, right, 31);
  ctx.fillStyle = '#8fa3b8';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText('RINGS', right - 150, 13);
  ctx.fillStyle = '#eef3e6';
  ctx.font = '700 19px ui-monospace, monospace';
  ctx.fillText(`${plane.ringsPassed}/8`, right - 150, 31);
  const clockColour = plane.timeLeft < 30 ? '#ff7a6b' : '#eef3e6';
  ctx.fillStyle = '#8fa3b8';
  ctx.font = '600 10px system-ui, sans-serif';
  ctx.fillText('TIME', right - 262, 13);
  ctx.fillStyle = clockColour;
  ctx.font = '700 19px ui-monospace, monospace';
  ctx.fillText(formatTime(plane.timeLeft), right - 262, 31);
  // The fuel state runs as a slim bar along the strip's bottom edge.
  ctx.fillStyle = plane.fuel < 26 ? '#e5484d' : '#7fc95e';
  ctx.fillRect(0, 42.5, W * clamp(plane.fuel / PLANE.startFuel, 0, 1), 3);

  if (plane.stalled && Math.sin(time * 10) > -0.3) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff6b5e';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText('— STALL —', W / 2, 84);
  }

  // The next-ring marker: a diamond on the ring, or an arrow at the edge.
  if (marker && !plane.finished) {
    const mx = clamp(marker.x, 26, W - 26);
    const my = clamp(marker.y, 66, H - 26);
    const offScreen = mx !== marker.x || my !== marker.y;
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = '#ffb340';
    ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(255,170,40,0.9)';
    ctx.shadowBlur = 10;
    ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd98a';
    ctx.font = '700 13px ui-monospace, monospace';
    const label = offScreen ? 'NEXT RING' : `${(marker.distance / 1000).toFixed(1)} km`;
    ctx.fillText(label, mx, my + 28);
  }
}

/** A centre-screen message that fades (ring scores, warnings). */
export function drawMessage(ctx, text, alpha) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 8;
  ctx.fillText(text, W / 2, 150);
  ctx.restore();
}

/** The title screen: name, brief, and the controls legend, over the strip. */
export function drawTitleScreen(ctx, best, time) {
  const shade = ctx.createLinearGradient(0, 0, 0, 330);
  shade.addColorStop(0, 'rgba(6,10,16,0.62)');
  shade.addColorStop(1, 'rgba(6,10,16,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, 330);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '800 54px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 10;
  ctx.fillText('SKYLINE COURIER', W / 2, 86);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#dfe9f2';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText('Fly the valley mail run: thread all 8 rings, mind the stall, bring her home.', W / 2, 120);
  if (best > 0) {
    ctx.fillStyle = '#9fc3e8';
    ctx.font = '700 14px ui-monospace, monospace';
    ctx.fillText(`BEST  ${best.toLocaleString('en-US')}`, W / 2, 146);
  }

  // The controls legend, bottom-left over the sky, clear of the panel.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(8,12,16,0.66)';
  ctx.beginPath();
  ctx.roundRect(22, 196, 352, 218, 10);
  ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('CONTROLS', 42, 222);
  ctx.fillStyle = '#e6edf3';
  ctx.font = '500 14.5px system-ui, sans-serif';
  const rows = [
    ['↑ / ↓  or mouse', 'pitch'],
    ['← / →  or mouse', 'bank & turn'],
    ['W / S  or wheel', 'throttle'],
    ['C', 'cockpit / chase view'],
    ['P', 'pause'],
    ['R', 'restart the run'],
  ];
  rows.forEach(([keys, what], i) => {
    const y = 250 + i * 27;
    ctx.fillStyle = '#9fc3e8';
    ctx.font = '700 13.5px ui-monospace, monospace';
    ctx.fillText(keys, 42, y);
    ctx.fillStyle = '#e6edf3';
    ctx.font = '500 14px system-ui, sans-serif';
    ctx.fillText(what, 218, y);
  });

  const pulse = 0.65 + 0.35 * Math.sin(time * 3);
  ctx.textAlign = 'center';
  ctx.fillStyle = `rgba(255,217,138,${pulse})`;
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText('CLICK OR PRESS ENTER — THEN FULL THROTTLE', W / 2, 414);
}

/** The pause veil. */
export function drawPausedScreen(ctx) {
  ctx.fillStyle = 'rgba(5,8,12,0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#eef3e6';
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.fillText('PAUSED', W / 2, H / 2 - 60);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = '#b9c8d4';
  ctx.fillText('Press P to fly on', W / 2, H / 2 - 28);
}

/** The results board that closes a sortie, good or bad. */
export function drawResultsScreen(ctx, plane, best, isBest) {
  ctx.fillStyle = 'rgba(5,8,12,0.5)';
  ctx.fillRect(0, 0, W, H);
  const panelW = 600;
  const panelH = 400;
  const px = (W - panelW) / 2;
  const py = 96;
  ctx.fillStyle = 'rgba(10,15,20,0.88)';
  ctx.beginPath();
  ctx.roundRect(px, py, panelW, panelH, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,64,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  const headline = plane.crashed ? 'DOWN IN THE VALLEY' : plane.outOfTime ? 'OUT OF TIME' : 'MAIL DELIVERED';
  ctx.fillStyle = plane.crashed ? '#ff8a7a' : '#ffd98a';
  ctx.font = '800 36px system-ui, sans-serif';
  ctx.fillText(headline, W / 2, py + 58);
  ctx.fillStyle = '#b9c8d4';
  ctx.font = '500 15px system-ui, sans-serif';
  if (plane.crashed) ctx.fillText(plane.crashReason, W / 2, py + 88);
  else if (plane.outOfTime) ctx.fillText('The clock ran out over the valley. The score stands.', W / 2, py + 88);
  else ctx.fillText('All eight rings threaded. The valley postmaster is pleased.', W / 2, py + 88);

  const rows = [
    ['Rings threaded', `${plane.ringsPassed} / 8`],
    ['Time in the air', formatTime(plane.elapsed)],
    ['Fuel remaining', `${Math.round(plane.fuel)} / ${PLANE.startFuel}`],
  ];
  ctx.font = '500 17px system-ui, sans-serif';
  rows.forEach(([label, value], i) => {
    const y = py + 140 + i * 34;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fc3e8';
    ctx.fillText(label, px + 70, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#eef3e6';
    ctx.font = '700 17px ui-monospace, monospace';
    ctx.fillText(value, px + panelW - 70, y);
    ctx.font = '500 17px system-ui, sans-serif';
  });
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(px + 70, py + 252);
  ctx.lineTo(px + panelW - 70, py + 252);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 22px system-ui, sans-serif';
  ctx.fillText('SCORE', px + 70, py + 292);
  ctx.textAlign = 'right';
  ctx.font = '800 30px ui-monospace, monospace';
  ctx.fillText(`${plane.score.toLocaleString('en-US')}`, px + panelW - 70, py + 294);
  ctx.textAlign = 'center';
  ctx.fillStyle = isBest ? '#7fc95e' : '#8fa3b8';
  ctx.font = '700 14px ui-monospace, monospace';
  ctx.fillText(isBest ? '★ NEW BEST ★' : `BEST  ${best.toLocaleString('en-US')}`, W / 2, py + 330);
  ctx.fillStyle = '#e6edf3';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('Press R or click to fly again', W / 2, py + 366);
}
