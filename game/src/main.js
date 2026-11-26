// Skyline Courier — boot and the one loop. The world is built once from
// the seed; the plane advances in fixed 1/120 s steps (several in a slow
// frame, none in a fast one); the renderer, cockpit and HUD paint what is
// there. Screens: title, play, paused, results.
//
// ?seed=N builds a different valley. ?shot=start|play|chase|end (with
// &seed=N) stages that scene instead of running the loop, paints it and
// sets window.__shotReady — that is how the screenshots are taken.

import { BEST_KEY, DEFAULT_SEED, STEP } from './config.js';
import { createWorld } from './world.js';
import { createPlane, stepPlane, EVENT_CRASH, EVENT_FINISH, EVENT_OUT_OF_TIME, EVENT_RING, EVENT_TOUCHDOWN } from './physics.js';
import { createRenderer } from './render.js';
import { drawCockpit } from './cockpit.js';
import { drawHud, drawMessage, drawPausedScreen, drawResultsScreen, drawTitleScreen } from './hud.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : DEFAULT_SEED;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

let plane = createPlane();
let screen = 'title';
let view = 'cockpit';
let best = readBest();
let isBest = false;
let message = { text: '', until: 0 };
let resultsAt = null;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest() {
  try {
    window.localStorage.setItem(BEST_KEY, String(best));
  } catch { /* storage may refuse; the best is a nicety */ }
}

function announce(text) {
  if (status) status.textContent = text;
}

function startRun(now) {
  plane = createPlane();
  view = 'cockpit';
  isBest = false;
  resultsAt = null;
  screen = 'play';
  message = { text: 'FULL THROTTLE — ROTATE AT 45 KT', until: now + 3.2 };
  announce('Flying. Thread the amber ring, then chase the next.');
  audio.unlock();
}

function endRun(now) {
  screen = 'results';
  resultsAt = null;
  if (plane.score > best) {
    best = plane.score;
    isBest = true;
    saveBest();
  }
  announce(plane.crashed ? `Crashed. Score ${plane.score}.` : `Run over. Score ${plane.score}.`);
}

/** Handle the events one physics step raised. */
function handleEvents(events, now) {
  if (events & EVENT_RING) {
    audio.chime();
    message = { text: `RING ${plane.ringsPassed} — +${plane.lastRingPoints.toLocaleString('en-US')}`, until: now + 2.2 };
  }
  if (events & EVENT_TOUCHDOWN) {
    message = { text: 'TOUCHDOWN', until: now + 1.6 };
  }
  if (events & EVENT_CRASH) {
    audio.thud();
    resultsAt = now + 0.9;
  }
  if (events & EVENT_FINISH) {
    if (!(events & EVENT_CRASH)) audio.fanfare();
    resultsAt = now + 0.7;
  }
  if (events & EVENT_OUT_OF_TIME) {
    resultsAt = now + 0.7;
  }
}

/** Draw the current frame, whichever screen the game is on. */
function draw(now) {
  const time = now;
  const effectiveView = screen === 'title' || screen === 'results' ? 'cockpit' : view;
  renderer.draw({ world, plane, view: effectiveView, time });
  if (effectiveView === 'cockpit') drawCockpit(ctx2d, plane, time);
  if (screen === 'title') {
    drawTitleScreen(ctx2d, best, time);
  } else if (screen === 'results') {
    drawResultsScreen(ctx2d, plane, best, isBest);
  } else {
    drawHud(ctx2d, plane, renderer.nextRingScreen, time);
    const alpha = Math.min(1, Math.max(0, (message.until - now) / 0.5));
    if (message.text && now < message.until) drawMessage(ctx2d, message.text, alpha);
    if (screen === 'paused') drawPausedScreen(ctx2d);
  }
}

const ctx2d = canvas.getContext('2d');

// A small read-only peephole for local testing tools: the live run state.
window.__skylineState = () => ({
  screen,
  view,
  x: plane.x, z: plane.z, alt: plane.alt, heading: plane.heading,
  speed: plane.speed, throttle: plane.throttle, grounded: plane.grounded,
  stalled: plane.stalled, ringsPassed: plane.ringsPassed, score: plane.score,
  fuel: plane.fuel, timeLeft: plane.timeLeft, crashed: plane.crashed, finished: plane.finished,
});

if (shot) {
  const staged = stageShot(shot, world, plane);
  screen = staged.screen;
  view = staged.view;
  if (screen === 'results' && plane.score > best) isBest = true;
  draw(0);
  draw(0);
  window.__shotReady = true;
} else {
  announce('Skyline Courier. Press Enter or click to fly the mail run.');
  let last = performance.now() / 1000;
  let accumulator = 0;
  const frame = () => {
    const now = performance.now() / 1000;
    const frameDt = Math.min(0.25, now - last);
    last = now;

    for (const code of input.takePresses()) {
      if (screen === 'title' && (code === 'Enter' || code === 'Space')) startRun(now);
      else if (screen === 'play' && code === 'KeyP') screen = 'paused';
      else if (screen === 'paused' && code === 'KeyP') screen = 'play';
      else if (screen === 'play' && code === 'KeyC') view = view === 'cockpit' ? 'chase' : 'cockpit';
      else if ((screen === 'play' || screen === 'results') && code === 'KeyR') startRun(now);
      else if (screen === 'results' && (code === 'Enter' || code === 'Space')) startRun(now);
    }
    if (input.takeClicks() > 0) {
      if (screen === 'title' || screen === 'results') startRun(now);
      else if (screen === 'paused') screen = 'play';
      audio.unlock();
    }

    if (screen === 'play') {
      const controls = input.pollControls(frameDt, performance.now());
      accumulator += frameDt;
      const steps = Math.min(40, Math.floor(accumulator / STEP));
      if (steps > 0) {
        accumulator -= steps * STEP;
        const perStep = { ...controls, throttleDelta: controls.throttleDelta / steps };
        for (let i = 0; i < steps; i += 1) {
          handleEvents(stepPlane(plane, world, perStep, STEP), now);
          if (plane.crashed || plane.finished) break;
        }
      }
      audio.setEngine(plane.throttle, plane.speed);
    }
    if (resultsAt !== null && now >= resultsAt && screen === 'play') endRun(now);
    draw(now);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
