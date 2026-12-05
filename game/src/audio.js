// Small WebAudio synth: thrust rumble, scan ping, discovery chime, dock clunk,
// hull alarm. Starts on the first input so browsers allow it; M mutes.
export function makeSfx() {
  let ctx = null;
  let master = null;
  let thrustGain = null;
  let muted = false;
  let lastAlarm = 0;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    // Looping filtered noise for the drive, gain follows thrust.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    thrustGain = ctx.createGain();
    thrustGain.gain.value = 0;
    noise.connect(filter).connect(thrustGain).connect(master);
    noise.start();
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain).connect(master);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  return {
    start() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; },
    setThrust(on) {
      if (!ctx || !thrustGain) return;
      thrustGain.gain.setTargetAtTime(on && !muted ? 0.16 : 0, ctx.currentTime, 0.08);
    },
    scan() { tone(880, 0.5, 'sine', 0.2, 1760); },
    survey() { tone(520, 0.18, 'triangle', 0.2); setTimeout(() => tone(780, 0.22, 'triangle', 0.18), 90); },
    harvest() { tone(300, 0.3, 'sine', 0.16, 180); },
    sell() { tone(990, 0.12, 'square', 0.08); setTimeout(() => tone(1320, 0.16, 'square', 0.07), 70); },
    dock() { tone(120, 0.25, 'sine', 0.3, 60); },
    hurt() { tone(140, 0.3, 'sawtooth', 0.22, 70); },
    relic() { [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.16), i * 110)); },
    alarm(now) {
      if (!ctx || muted || now - lastAlarm < 1.6) return;
      lastAlarm = now;
      tone(1180, 0.14, 'square', 0.07);
      setTimeout(() => tone(1180, 0.14, 'square', 0.07), 180);
    },
    click() { tone(700, 0.06, 'sine', 0.1); },
  };
}
