// Hushvein's sounds, all made here with WebAudio oscillators and noise: no sound file is loaded, so
// the game stays a handful of static files. Every sound is a short blip; a muted game makes none.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let noiseBuffer = null;

  /** The audio context, made on the first gesture the browser will allow. */
  function context() {
    if (!ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /** A single tone: `from` hertz sliding to `to` over `dur` seconds. */
  function tone(from, to, dur, type, gain) {
    const c = context();
    if (!c || muted) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const amp = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    if (to && to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(24, to), now + dur);
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(amp).connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.04);
  }

  /** A short filtered noise burst: the sound of a pick on stone. */
  function crunch(gain, freq, dur) {
    const c = context();
    if (!c || muted) return;
    if (!noiseBuffer) {
      noiseBuffer = c.createBuffer(1, Math.floor(c.sampleRate * 0.3), c.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    }
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = freq;
    band.Q.value = 1.1;
    const amp = c.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(band).connect(amp).connect(c.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  return {
    /** The miner's first click wakes the context. */
    unlock() {
      context();
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (!muted) tone(660, 880, 0.08, 'triangle', 0.06);
      return muted;
    },
    /** A pick tapping a block kind. */
    hit(key) {
      if (key === 'loam' || key === 'placedLoam') crunch(0.16, 520, 0.07);
      else if (key === 'ember') tone(880, 1180, 0.05, 'triangle', 0.05);
      else crunch(0.2, 1500, 0.06);
    },
    /** A block giving way. */
    breakBlock(key) {
      if (key === 'loam' || key === 'placedLoam') {
        crunch(0.26, 340, 0.13);
        tone(180, 90, 0.1, 'sine', 0.07);
      } else if (key === 'ember') {
        tone(780, 1300, 0.18, 'sine', 0.09);
      } else {
        crunch(0.3, 900, 0.12);
        tone(140, 70, 0.12, 'sine', 0.09);
      }
    },
    place() {
      tone(300, 160, 0.07, 'square', 0.05);
      crunch(0.1, 2200, 0.04);
    },
    ember() {
      tone(660, 660, 0.12, 'sine', 0.1);
      setTimeout(() => tone(990, 990, 0.16, 'sine', 0.08), 70);
      setTimeout(() => tone(1320, 1320, 0.22, 'sine', 0.06), 150);
    },
    alarm() {
      tone(220, 180, 0.16, 'sawtooth', 0.05);
    },
    deny() {
      tone(180, 120, 0.1, 'square', 0.05);
    },
    win() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((f, i) => setTimeout(() => tone(f, f, 0.3, 'triangle', 0.08), i * 130));
    },
    lose() {
      tone(300, 90, 0.7, 'sawtooth', 0.07);
      setTimeout(() => tone(160, 60, 0.9, 'sine', 0.06), 160);
    },
  };
}
