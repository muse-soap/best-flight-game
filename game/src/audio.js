// Sound, synthesised live with WebAudio — no audio files. A piston engine
// (sawtooth through a low-pass, pitched by throttle), wind rush (filtered
// noise, louder with speed), the ring chime, a crash thud and a small
// fanfare for a finished run. The context is only created on a user
// gesture, and every call is guarded: silence is better than an error.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineFilter = null;
  let engineGain = null;
  let windGain = null;

  /** Create the context and the running engine/wind loops. Call on a gesture. */
  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 42;
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 320;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0.0;
      engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const wind = ctx.createBufferSource();
      wind.buffer = noiseBuffer;
      wind.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 640;
      windFilter.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      wind.connect(windFilter).connect(windGain).connect(ctx.destination);
      wind.start();
    } catch {
      ctx = null;
    }
  }

  /** Shape the engine and wind loops from the plane's state, once a frame. */
  function setEngine(throttle, speed) {
    if (!ctx || !engineOsc) return;
    const t = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(40 + throttle * 68 + speed * 0.25, t, 0.08);
    engineFilter.frequency.setTargetAtTime(280 + throttle * 950, t, 0.1);
    engineGain.gain.setTargetAtTime(0.028 + throttle * 0.075, t, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.11, speed * speed * 0.000016), t, 0.15);
  }

  /** A short two-note bell, struck at a frequency, `when` seconds from now. */
  function bell(freq, when, length, volume) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const start = ctx.currentTime + when;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + length + 0.05);
  }

  return {
    unlock,
    setEngine,
    /** The ring chime: two bright notes. */
    chime() {
      try {
        bell(1318, 0, 0.4, 0.16);
        bell(1760, 0.07, 0.5, 0.14);
      } catch { /* silence is fine */ }
    },
    /** A finished run: a small rising fanfare. */
    fanfare() {
      try {
        bell(659, 0, 0.35, 0.15);
        bell(880, 0.11, 0.35, 0.15);
        bell(1318, 0.22, 0.6, 0.16);
      } catch { /* silence is fine */ }
    },
    /** The crash: a low thud of noise and falling tone. */
    thud() {
      if (!ctx) return;
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(130, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(28, ctx.currentTime + 0.4);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45);
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.5);
        if (engineGain) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        if (windGain) windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      } catch { /* silence is fine */ }
    },
  };
}
