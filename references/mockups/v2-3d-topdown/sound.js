// All the sound is made in code with the Web Audio API, so there are no audio files.
const BPM = 88, BEAT = 60 / BPM, BARS = 40, LOOP = BARS * 4 * BEAT, TAIL = 4, RATE = 32000;
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

// Each chord is a bass note, its fifth, and the notes played above them (MIDI numbers).
const CHORDS = {
  Fmaj9: [41, 48, [57, 60, 64, 67]], F69: [41, 48, [57, 62, 67, 72]], Gm9: [43, 50, [58, 62, 65, 69]],
  C13: [48, 43, [58, 62, 64, 69]], C9sus: [48, 43, [58, 62, 65, 67]], Am7: [45, 40, [55, 60, 64, 67]],
  D7b9: [50, 45, [54, 60, 63, 69]], Dm9: [50, 45, [53, 60, 64, 69]], Bbmaj9: [46, 41, [57, 60, 62, 65]],
  Eb9: [39, 46, [55, 61, 65, 70]],
};
const INTRO = ['Fmaj9', 'Gm9', 'Fmaj9', 'C9sus'];
const VERSE = ['Fmaj9', 'Fmaj9', 'Gm9', 'C13', 'Am7', 'D7b9', 'Gm9', 'C13'];
const BRIDGE = ['Bbmaj9', 'Eb9', 'Am7', 'Dm9', 'Gm9', 'C9sus', 'Fmaj9', 'F69'];
const SONG = [...INTRO, ...VERSE, ...VERSE, ...BRIDGE, ...VERSE, ...INTRO];

// Melody notes are [bar, beat, note, length in beats].
const VERSE_TUNE = [
  [0, .5, 72, .5], [0, 1.5, 76, 1], [0, 2.5, 79, 1.5], [1, .5, 76, 1], [1, 1.5, 74, .5], [1, 2, 72, 2],
  [2, .5, 74, .5], [2, 1, 77, .5], [2, 1.5, 81, 1], [2, 2.5, 79, 1.5], [3, 0, 76, 1.5], [3, 1.5, 74, .5], [3, 2, 69, 2],
  [4, .5, 72, .5], [4, 1, 76, .5], [4, 1.5, 79, 1], [4, 2.5, 83, 1.5], [5, 0, 81, 1.5], [5, 1.5, 78, .5], [5, 2, 75, 2],
  [6, 0, 74, 1.5], [6, 1.5, 77, .5], [6, 2, 81, 1], [6, 3, 79, 1], [7, 0, 76, 1.5], [7, 1.5, 74, 2.5],
];
const BRIDGE_TUNE = [
  [0, 0, 74, 3], [0, 3, 77, 1], [1, 0, 79, 2.5], [1, 2.5, 77, .5], [1, 3, 73, 1], [2, 0, 76, 3], [2, 3, 72, 1],
  [3, 0, 69, 1.5], [3, 1.5, 72, .5], [3, 2, 76, 2], [4, 0, 74, 1.5], [4, 1.5, 77, .5], [4, 2, 81, 2],
  [5, 0, 79, 3], [5, 3, 77, 1], [6, 0, 76, 4],
];
const SPARKLE = [[1, 1, 79, .5], [1, 1.5, 84, .5], [1, 2, 86, 1.5], [3, 1, 77, .5], [3, 1.5, 81, .5], [3, 2, 86, 1.5]];

function noiseBuffer(ctx, seconds) {
  const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function band(ctx, out) {
  const noise = noiseBuffer(ctx, 1);
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const osc = (type, f, t, end, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(t); o.stop(end); return o; };
  const filter = (type, f, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.connect(to); return n; };
  const pluck = (t, peak, decay, to) => { const g = gain(0, to); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + decay); return g; };
  const hit = (t, peak, decay, type, f) => { const s = ctx.createBufferSource(); s.buffer = noise; s.connect(filter(type, f, pluck(t, peak, decay, out))); s.start(t, Math.random() * .5); s.stop(t + decay); };
  return {
    // Electric piano: one sine wave bends another, which gives the bell-like attack.
    keys(t, midi, len, vol) {
      const f = hz(midi), end = t + len + .5, amp = pluck(t, vol, len + .5, out);
      const car = osc('sine', f, t, end, amp), depth = pluck(t, f * 1.4, .7, car.frequency);
      osc('sine', f, t, end, depth); osc('sine', f * 7, t, t + .12, pluck(t, vol * .12, .12, out));
    },
    vibes(t, midi, len, vol) {
      const f = hz(midi), d = len + 1.1, wob = gain(1, out), amp = pluck(t, vol, d, wob);
      osc('sine', 5.2, t, t + d, gain(.16, wob.gain));
      osc('sine', f, t, t + d, amp); osc('sine', f * 4, t, t + .35, pluck(t, vol * .22, .35, out));
    },
    flute(t, midi, len, vol) {
      const g = gain(0, out), end = t + len + .12; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .09);
      g.gain.setValueAtTime(vol, t + Math.max(.1, len - .1)); g.gain.linearRampToValueAtTime(0, end);
      const o = osc('triangle', hz(midi), t, end, filter('lowpass', 2200, g)), v = gain(0, o.frequency);
      v.gain.setValueAtTime(0, t + .2); v.gain.linearRampToValueAtTime(hz(midi) * .006, t + .7); osc('sine', 5, t, end, v);
    },
    bass(t, midi, len, vol) {
      const amp = pluck(t, vol, len + .15, out); osc('triangle', hz(midi), t, t + len + .15, filter('lowpass', 520, amp));
    },
    strings(t, notes, len, vol) {
      const g = gain(0, out), end = t + len + .7; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .8);
      g.gain.setValueAtTime(vol, t + len); g.gain.linearRampToValueAtTime(0, end);
      const lp = filter('lowpass', 1100, g);
      for (const n of notes) for (const cents of [-6, 6]) osc('sawtooth', hz(n), t, end, lp).detune.value = cents;
    },
    shaker(t, vol) { hit(t, vol, .06, 'highpass', 6500); },
    rim(t, vol) { hit(t, vol, .04, 'bandpass', 1900); osc('sine', 820, t, t + .04, pluck(t, vol * .5, .04, out)); },
    kick(t, vol) { const o = osc('sine', 95, t, t + .22, pluck(t, vol, .2, out)); o.frequency.exponentialRampToValueAtTime(48, t + .1); },
  };
}

// Plays the whole song into a buffer once, so looping it costs almost nothing while the map runs.
export async function renderSong() {
  const ctx = new OfflineAudioContext(2, Math.ceil((LOOP + TAIL) * RATE), RATE);
  const mix = ctx.createGain(); mix.gain.value = 1.4; mix.connect(ctx.destination);
  const room = ctx.createBuffer(2, RATE * 2, RATE);
  for (const c of [0, 1]) { const d = room.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.5; }
  const reverb = ctx.createConvolver(), wet = ctx.createGain(); reverb.buffer = room; wet.gain.value = .22; reverb.connect(wet).connect(mix);
  const track = (pan, send) => { const p = ctx.createStereoPanner(), s = ctx.createGain(); p.pan.value = pan; s.gain.value = send; p.connect(mix); p.connect(s).connect(reverb); return band(ctx, p); };
  const piano = track(-.22, .7), lead = track(.2, 1), low = track(0, .1), pad = track(0, .8), drums = track(.1, .3);

  // Notes are added one bar at a time, because lining up the whole song at once is very slow.
  const bars = SONG.map((name, bar) => [() => {
    const [root, fifth, notes] = CHORDS[name], at = b => (bar * 4 + b) * BEAT;
    const full = bar >= 4 && bar < 36, bridge = bar >= 20 && bar < 28;
    for (const b of bar % 2 ? [0, 1, 2.5] : [0, 1.5, 3]) notes.forEach((n, i) => piano.keys(at(b) + i * .012, n, BEAT * 1.3, b ? .05 : .065));
    if (!full || bridge || bar >= 28) pad.strings(at(0), notes, BEAT * 4, .011);
    low.bass(at(0), root, BEAT * 1.4, .3); low.bass(at(2), fifth, BEAT * 1.4, .25);
    if (full) {
      low.bass(at(1.5), root, BEAT * .4, .15); low.bass(at(3.5), fifth, BEAT * .4, .13);
      for (let i = 0; i < 8; i++) drums.shaker(at(i / 2), i % 2 ? .05 : .028);
      drums.kick(at(0), .24); drums.kick(at(2), .18);
      for (const b of bar % 2 ? [1, 2.5] : [0, 1.5, 3]) drums.rim(at(b), .045);
    }
  }]);
  const play = (tune, bar, inst, vol, up = 0) => tune.forEach(([b, beat, n, len]) => bars[bar + b].push(() => lead[inst](((bar + b) * 4 + beat) * BEAT, n + up, len * BEAT, vol)));
  play(SPARKLE, 0, 'vibes', .06); play(VERSE_TUNE, 4, 'vibes', .13);
  play(VERSE_TUNE, 12, 'flute', .085); play(SPARKLE, 16, 'vibes', .05);
  play(BRIDGE_TUNE, 20, 'flute', .09); play(VERSE_TUNE, 28, 'vibes', .12); play(VERSE_TUNE, 28, 'flute', .035, -12);
  play(SPARKLE, 36, 'vibes', .06);

  bars.forEach((notes, bar) => {
    const add = () => notes.forEach(note => note());
    if (!bar) return add();
    ctx.suspend(bar * 4 * BEAT - .05).then(() => { add(); ctx.resume(); });
  });

  // Fold the last echoes back onto the start so the loop has no gap.
  const long = await ctx.startRendering(), n = Math.round(LOOP * RATE), song = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: RATE });
  for (const c of [0, 1]) {
    const from = long.getChannelData(c), to = song.getChannelData(c); to.set(from.subarray(0, n));
    for (let i = n; i < from.length; i++) to[i - n] += from[i];
  }
  return song;
}

// The sound of a flat-plane V8 flat out, built one cylinder firing at a time.
// These engines fire evenly from side to side, which is why they scream instead of rumble.
const ENGINE_LOUDNESS = .8; // when zoomed all the way in
const SHIFT = 1.3; // seconds into the recording when it changes gear
export function engineSound(ctx) {
  const rate = ctx.sampleRate, b = ctx.createBuffer(1, rate * 3, rate), out = b.getChannelData(0);
  const cylinders = Array.from({ length: 8 }, (_, i) => (i % 2 ? .82 : 1) * (.93 + Math.random() * .14)); // the two sides aren't quite equal
  const pipes = [.0019, .0023].map(sec => ({ d: new Float32Array(Math.round(sec * rate)), i: 0 })); // exhaust pipes, which echo and add the metallic edge
  const ring = (freq, q) => { const w = 2 * Math.PI * freq / rate, a = Math.sin(w) / (2 * q), c = Math.cos(w); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return x => { const y = (a * (x - x2) + 2 * c * y1 - (1 - a) * y2) / (1 + a); x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; };
  const body = [[400, 1.1, 1], [900, 1.6, .85], [1800, 2, .45], [2900, 2, .18]].map(([f, q, g]) => [ring(f, q), g]);
  let turn = 0, fired = 0, blast = 0, loudest = 0; const fade = Math.exp(-1 / (.00045 * rate));
  for (let n = 0; n < out.length; n++) {
    const t = n / rate, shifting = t > SHIFT && t < SHIFT + .07;
    const rpm = t < SHIFT ? 5400 + 1200 * t / SHIFT : 5000 + 1300 * Math.min(1, (t - SHIFT) / 1.5);
    turn += rpm / 60 * 4 / rate; // eight cylinders fire over two turns of the engine
    if (turn >= 1) { turn -= 1; fired = (fired + 1) % 8; blast += cylinders[fired] * (.95 + Math.random() * .1) * (shifting ? (Math.random() < .25 ? 1.3 : .05) : 1); }
    blast *= fade;
    const pipe = pipes[fired % 2], push = blast * (1 + (Math.random() - .5) * .35), echo = push - .5 * pipe.d[pipe.i];
    pipe.d[pipe.i] = echo; pipe.i = (pipe.i + 1) % pipe.d.length;
    out[n] = Math.tanh(2.2 * body.reduce((sum, [f, g]) => sum + f(echo) * g, 0));
    loudest = Math.max(loudest, Math.abs(out[n]));
  }
  for (let n = 0; n < out.length; n++) out[n] /= loudest;
  return b;
}

// The sports car going past. The volume, pitch and speaker position all come from how far away the car
// really is at each moment, and `peak` is how many seconds until it's closest.
export function driveBy(ctx, out, noise, engine, { peak, miss, speed, pan }) {
  const LENGTH = peak + 1.3, STEPS = 120, t = ctx.currentTime + .02;
  const curve = f => Float32Array.from({ length: STEPS }, (_, i) => f(i / (STEPS - 1) * LENGTH));
  const near = Math.max(miss, 18), distance = s => Math.hypot(near, (s - peak) * speed);
  const closeness = s => near / distance(s) * Math.min(1, s / .15, (LENGTH - s) / .7);
  // Sound waves bunch up in front of a moving car and stretch out behind it (the Doppler effect).
  const doppler = s => 1 / (1 + 1.2 * (speed * (s - peak) * speed / distance(s)) / 343);
  const follow = (param, f) => param.setValueCurveAtTime(curve(f), t, LENGTH);
  const level = ctx.createGain(), side = ctx.createStereoPanner(); level.gain.value = ENGINE_LOUDNESS; level.connect(side).connect(out);
  follow(side.pan, s => Math.max(-.8, Math.min(.8, pan(s))));
  const layer = (buffer, type, hz, loud, offset) => {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = buffer; f.type = type; g.gain.value = 0;
    src.connect(f).connect(g).connect(level); follow(src.playbackRate, doppler); follow(f.frequency, hz); follow(g.gain, loud);
    src.start(t, offset); src.stop(t + LENGTH); return src;
  };
  layer(engine, 'lowpass', s => 1000 + 5000 * closeness(s), s => .8 * closeness(s), Math.max(0, SHIFT - .15 - peak * 1.2)); // lands the gear change just after it passes
  layer(noise, 'lowpass', s => 300 + 700 * closeness(s), s => .12 * closeness(s) ** 2, 0).onended = () => { level.disconnect(); side.disconnect(); };
}

// Everyday noises from normal traffic.
export function trafficNoise(ctx, out, kind, { vol, pan }) {
  const t = ctx.currentTime + .02, side = ctx.createStereoPanner(), g = ctx.createGain(), f = ctx.createBiquadFilter();
  side.pan.value = pan; f.type = 'lowpass'; f.connect(g).connect(side).connect(out); g.gain.value = 0;
  const tone = (type, freq, end) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.connect(f); o.start(t); o.stop(end); return o; };
  const press = (from, len, v) => { g.gain.setValueAtTime(0, t + from); g.gain.linearRampToValueAtTime(v, t + from + .015); g.gain.setValueAtTime(v, t + from + len); g.gain.linearRampToValueAtTime(0, t + from + len + .05); };
  let end = t + 1, last;
  if (kind === 'honk' || kind === 'beep beep') { // a car horn is two notes at once
    const low = 370 + Math.random() * 90; f.frequency.value = 2100;
    if (kind === 'honk') press(0, .45, vol * .16); else { press(0, .1, vol * .16); press(.2, .13, vol * .16); }
    tone('sawtooth', low, end); last = tone('sawtooth', low * 1.26, end);
  } else if (kind === 'squeak') { // brakes
    end = t + .6; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 6; press(.05, .35, vol * .1);
    last = tone('triangle', 2450, end); last.frequency.linearRampToValueAtTime(2750, end); tone('triangle', 2480, end);
  } else { // someone's stereo is up too loud
    // Small speakers can't play really deep bass, so each thump starts higher and is pushed hard enough to add overtones.
    const beat = .34, hits = [0, 1.5, 2, 4, 5.5, 6, 7, 8, 9.5, 10]; end = t + 4.2; f.frequency.value = 480;
    const push = ctx.createWaveShaper(), thump = ctx.createGain(), hum = ctx.createGain(); push.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 3));
    thump.gain.value = 0; hum.gain.value = .5; hum.connect(thump).connect(push).connect(f);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * .42, t + .7); g.gain.setValueAtTime(vol * .42, t + 3); g.gain.linearRampToValueAtTime(0, end); // drives up, drives off
    const kick = ctx.createOscillator(), bass = ctx.createOscillator(); kick.connect(thump); bass.type = 'triangle'; bass.connect(hum);
    hits.forEach((h, n) => {
      const at = t + h * beat; if (at > end - .3) return;
      kick.frequency.setValueAtTime(190, at); kick.frequency.exponentialRampToValueAtTime(62, at + .09); bass.frequency.setValueAtTime([98, 98, 116, 87][(n / 3 | 0) % 4], at);
      thump.gain.setValueAtTime(0, at); thump.gain.linearRampToValueAtTime(1, at + .006); thump.gain.exponentialRampToValueAtTime(.02, at + .3);
    });
    for (const o of [kick, bass]) { o.start(t); o.stop(end); } last = kick;
  }
  last.onended = () => { g.disconnect(); side.disconnect(); };
}

// Browsers block sound until the visitor clicks or presses a key, so everything starts there.
export function setupSound(button) {
  let on = localStorage.getItem('sound') !== 'off', ctx, master, noise, engines, engineVolume;
  const label = () => { button.textContent = `\u266A SOUND ${on ? 'ON' : 'OFF'}`; button.setAttribute('aria-pressed', on); };
  const sync = () => ctx && (on && !document.hidden ? ctx.resume() : ctx.suspend());
  async function start() {
    if (ctx || !on) return;
    ctx = new AudioContext(); master = ctx.createDynamicsCompressor(); master.connect(ctx.destination);
    // Sports cars skip the compressor, because it evens out loud and quiet and would hide the change in volume.
    engineVolume = ctx.createGain(); engineVolume.gain.value = 0; engineVolume.connect(ctx.destination); noise = noiseBuffer(ctx, 2); engines = [engineSound(ctx), engineSound(ctx)]; sync();
    const music = ctx.createBufferSource(), g = ctx.createGain(); music.buffer = await renderSong(); music.loop = true;
    g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(.75, ctx.currentTime + 2.5); music.connect(g).connect(master); music.start();
  }
  button.addEventListener('click', () => {
    if (on && !ctx) return start();
    on = !on; localStorage.setItem('sound', on ? 'on' : 'off'); label(); start(); sync();
  });
  for (const type of ['pointerup', 'keydown']) addEventListener(type, e => { if (!button.contains(e.target)) start(); });
  document.addEventListener('visibilitychange', sync); label();
  return {
    // Both of these return true if the sound played.
    sportsCar(options) {
      if (!ctx || ctx.state !== 'running') return false;
      driveBy(ctx, engineVolume, noise, engines[(Math.random() * engines.length) | 0], options); return true;
    },
    // From 0 to 1. Changing it also changes a car that's already going past.
    setEngineVolume(v) {
      if (ctx) engineVolume.gain.setTargetAtTime(Math.max(0, Math.min(1, v)), ctx.currentTime, .05);
    },
    traffic(kind, options) {
      if (!ctx || ctx.state !== 'running') return false;
      trafficNoise(ctx, master, kind, options); return true;
    },
  };
}
