// Procedural WebAudio: engine hum tracking throttle, wind rush with speed,
// and short chimes for rings, cargo and touchdown. No audio files.
export function createAudio() {
  let ctx = null, engine = null, engineGain = null, windGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 55;
    const osc2 = ctx.createOscillator(); osc2.type = 'square'; osc2.frequency.value = 28;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    osc.connect(filter); osc2.connect(filter); filter.connect(engineGain); engineGain.connect(ctx.destination);
    osc.start(); osc2.start();
    engine = { osc, osc2, filter };
    const noise = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buf; noise.loop = true;
    const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 900;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(band); band.connect(windGain); windGain.connect(ctx.destination);
    noise.start();
  }
  function chime(freqs, gap = 0.09, type = 'sine') {
    if (!ctx || muted) return;
    freqs.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f;
      const t = ctx.currentTime + i * gap;
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.45);
    });
  }
  return {
    start: ensure,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    update(a) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engine.osc.frequency.setTargetAtTime(48 + a.throttle * 92, t, 0.08);
      engine.osc2.frequency.setTargetAtTime(24 + a.throttle * 46, t, 0.08);
      engine.filter.frequency.setTargetAtTime(320 + a.throttle * 900, t, 0.1);
      engineGain.gain.setTargetAtTime(a.crashed ? 0 : 0.028 + a.throttle * 0.075, t, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.11, a.speed / 900), t, 0.15);
    },
    event(name) {
      if (name === 'ring') chime([880, 1318]);
      else if (name === 'cargo') chime([659, 880, 1174]);
      else if (name === 'landed') chime([523, 659, 784, 1046], 0.11);
      else if (name === 'takeoff') chime([392, 587]);
      else if (name === 'crash') chime([160, 90], 0.16, 'triangle');
    },
  };
}
