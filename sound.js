'use strict';
/* All sounds are synthesised in the browser: no audio files needed. */
const Snd = (() => {
  let ctx, out, musicOut, musicOn = true, song = '', step = 0, nextAt = 0, noiseBuf, layers = [], kind = '', timers = {};
  const r = (a, b) => a + Math.random() * (b - a);
  function init(audioContext) {
    if (ctx) return;
    ctx = audioContext; out = ctx.createGain(); out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    musicOut = ctx.createGain(); musicOut.gain.value = .55; musicOut.connect(out);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const mute = m => { if (out) out.gain.value = m ? 0 : 1; };
  function chain(vol, pan, bus) {
    const dest = bus || out;
    const g = ctx.createGain(); g.gain.value = 0;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan || 0)); g.connect(p).connect(dest); } else g.connect(dest);
    return g;
  }
  // a pitched note that slides from f to f2
  function tone(f, f2, dur, vol, o = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + (o.at || 0), osc = ctx.createOscillator(), g = chain(vol, o.pan, o.bus);
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t); osc.frequency.exponentialRampToValueAtTime(f2, t + dur);
    if (o.vib) { const l = ctx.createOscillator(), a = ctx.createGain(); l.frequency.value = o.vib; a.gain.value = o.depth || f * .08; l.connect(a).connect(osc.frequency); l.start(t); l.stop(t + dur); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.03, dur / 4)); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    let node = osc;
    if (o.lp) { const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = o.lp; osc.connect(flt); node = flt; }
    node.connect(g); osc.start(t); osc.stop(t + dur + .05);
  }
  // filtered noise: hisses, splashes, thunder
  function noise(type, f, f2, dur, vol, o = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + (o.at || 0), src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = chain(vol, o.pan, o.bus);
    src.buffer = noiseBuf; src.loop = true; flt.type = type; flt.Q.value = o.q || .8;
    flt.frequency.setValueAtTime(f, t); flt.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + (o.attack || dur * .15)); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    src.connect(flt).connect(g); src.start(t, r(0, 2)); src.stop(t + dur + .05);
  }
  const calls = {
    hiss: (v = 1) => { noise('highpass', 3800, 5200, 1.1, .16 * v, {attack:.12}); noise('bandpass', 6500, 4800, 1, .12 * v, {q:3}); },
    frog: (v = 1, pan) => { const base = r(85, 150); for (let k = 0; k < 2; k++) for (let i = 0; i < 9; i++) tone(base * 2.2, base * 1.7, .022, .16 * v, {type:'sawtooth', lp:900, pan, at:k * .3 + i * .024}); },
    mouse: (v = 1, pan) => { for (let i = 0; i < 3; i++) tone(r(3200, 3800), r(4200, 5000), .06, .045 * v, {pan, at:i * .1}); },
    bird: (v = 1, pan) => { const f = r(1800, 3200), n = 2 + Math.random() * 5 | 0; for (let i = 0; i < n; i++) tone(f * r(.8, 1.2), f * r(1, 1.6), r(.07, .18), .05 * v, {pan, at:i * .16}); },
    parrot: (v = 1, pan) => { for (let i = 0; i < 3; i++) tone(r(1300, 1600), 800, .16, .06 * v, {type:'sawtooth', lp:2600, vib:55, depth:220, pan, at:i * .2}); },
    monkey: (v = 1, pan) => { for (let i = 0; i < 5; i++) tone(320 + i * 45, 560 + i * 70, .17, .09 * v, {type:'triangle', pan, at:i * .24}); },
    owl: (v = 1, pan) => { tone(390, 370, .35, .12 * v, {pan}); tone(390, 340, .8, .13 * v, {pan, at:.5, vib:6, depth:8}); },
    cricket: (v = 1, pan) => { for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) tone(4600, 4550, .018, .025 * v, {pan, at:k * .22 + i * .028}); },
    cicada: (v = 1, pan) => noise('bandpass', 5200, 5600, 2.2, .035 * v, {q:14, attack:.8, pan}),
    drip: (v = 1, pan) => tone(r(700, 900), r(1700, 2100), .09, .08 * v, {pan}),
    wolf: (v = 1, pan) => tone(330, 560, 2.2, .07 * v, {type:'triangle', vib:5, depth:10, lp:1200, pan}),
    thunder: () => { noise('lowpass', 500, 60, 3.2, .7, {attack:.05}); noise('lowpass', 1800, 120, .6, .3, {attack:.01}); },
    rumble: () => noise('lowpass', 130, 50, 2.5, .5, {attack:.6}),
    chitter: (v = 1, pan) => { for (let i = 0; i < 7; i++) tone(r(900, 1300), r(600, 800), .05, .08 * v, {type:'square', lp:2400, pan, at:i * .065}); },
    crunch: () => { noise('lowpass', 2200, 300, .16, .4, {attack:.005}); tone(260, 90, .18, .2, {type:'triangle'}); },
    rare: () => [880, 1109, 1319, 1760, 2217].forEach((f, i) => tone(f, f * 1.01, .5, .08, {at:i * .09})),
    level: () => [392, 523, 659, 784].forEach((f, i) => tone(f, f, .3, .1, {type:'triangle', at:i * .12})),
    hurt: () => { calls.hiss(1.5); tone(200, 55, .5, .22, {type:'sawtooth', lp:700}); },
    tick: () => tone(1100, 1000, .06, .08, {type:'square', lp:2000})
  };
  // continuous beds: wind, running water, rain
  function bed(type, f, vol, q, lfo) {
    const src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; src.loop = true; flt.type = type; flt.frequency.value = f; flt.Q.value = q || .5; g.gain.value = vol;
    if (lfo) { const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.value = lfo; a.gain.value = f * .35; o.connect(a).connect(flt.frequency); o.start(); layers.push(o); }
    src.connect(flt).connect(g).connect(out); src.start(); layers.push(src);
  }
  function ambient(name, beds, wild) {
    if (!ctx || name === kind) return;
    kind = name; layers.forEach(s => s.stop()); layers = []; timers = {};
    beds.forEach(b => bed(...b));
    Object.entries(wild).forEach(([call, every]) => timers[call] = {every, left:r(.3, every)});
  }
  /* ---- music, composed on the fly ---- */
  // scales as semitones above the root
  const SONGS = {
    tribal: {bpm:104, root:196, scale:[0, 3, 5, 7, 10, 12, 15], drum:'D..s.sD.D..s.s.s', voice:'flute', tune:[0,-1,2,-1,3,-1,2,0, 4,-1,3,2,0,-1,-1,-1, 0,2,3,-1,5,-1,4,3, 2,-1,0,-1,-1,-1,-1,-1]},
    arabic: {bpm:96,  root:146.8, scale:[0, 1, 4, 5, 7, 8, 10, 12], drum:'D.t...t.D...t...', voice:'oud', tune:[0,1,2,-1,3,2,1,0, 4,-1,5,4,3,2,3,-1, 7,6,5,4,5,-1,4,3, 2,3,2,1,0,-1,-1,-1]},
    night:  {bpm:72,  root:174.6, scale:[0, 2, 3, 7, 8, 12], drum:'D.......s.......', voice:'flute', tune:[0,-1,-1,-1,3,-1,2,-1,-1,-1,-1,-1,4,-1,3,-1]},
    frost:  {bpm:70,  root:261.6, scale:[0, 2, 4, 7, 9, 12, 14], drum:'................', voice:'bell', tune:[0,-1,3,-1,4,-1,-1,-1,5,-1,3,-1,1,-1,-1,-1]},
    war:    {bpm:124, root:110, scale:[0, 1, 3, 7, 8, 12], drum:'D.DsD.s.D.DsDsss', voice:'horn', tune:[0,-1,-1,-1,-1,-1,-1,-1,1,-1,-1,-1,3,-1,1,-1]}
  };
  function note(voice, f, at) {
    const bus = musicOut;
    if (voice === 'oud') { // plucked strings with a quick double stroke
      for (const d of [0, .085]) { tone(f, f * .995, .34, .09, {type:'sawtooth', lp:1700, at:at + d, bus}); tone(f * 2, f * 2, .18, .025, {type:'triangle', at:at + d, bus}); }
    } else if (voice === 'bell') { tone(f * 2, f * 2, 1.6, .06, {at, bus}); tone(f * 5.4, f * 5.4, .5, .012, {at, bus}); }
    else if (voice === 'horn') tone(f, f * 1.02, 1.1, .09, {type:'sawtooth', lp:600, at, bus});
    else { tone(f * 2, f * 2, .42, .085, {type:'triangle', vib:5.5, depth:f * .025, at, bus}); noise('bandpass', f * 4, f * 4, .25, .018, {at, q:6, bus}); }
  }
  function drum(hit, style, at) {
    const bus = musicOut;
    if (hit === 'D') { tone(style === 'arabic' ? 130 : 105, 52, .28, .34, {at, bus}); noise('lowpass', 900, 200, .08, .12, {at, bus}); }
    if (hit === 's') { tone(240, 180, .09, .12, {type:'triangle', at, bus}); noise('bandpass', 1500, 1100, .09, .12, {at, q:1.5, bus}); }
    if (hit === 't') noise('bandpass', 3200, 2600, .07, .17, {at, q:3, bus}); // the sharp "tek" of a darbuka
  }
  function playSong(dt, danger) {
    const s = SONGS[song];
    if (!ctx || !s || !musicOn) return;
    const len = 60 / (s.bpm * (danger ? 1.3 : 1)) / 4;
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + .05;
    while (nextAt < ctx.currentTime + .2) {
      const at = nextAt - ctx.currentTime, i = step % 16;
      drum(s.drum[i], song, at);
      if (song === 'tribal' || song === 'war') { if (i % 2 === 0) noise('highpass', 6000, 7000, .05, i % 4 ? .025 : .045, {at, bus:musicOut}); }
      if (song === 'arabic' && i % 4 === 2) noise('highpass', 7000, 7500, .06, .05, {at, bus:musicOut}); // tambourine
      if (step % 32 === 0) tone(s.root / 2, s.root / 2, len * 30, .045, {type:'sawtooth', lp:320, at, bus:musicOut}); // drone
      if (step % 2 === 0) {
        const n = s.tune[(step / 2) % s.tune.length];
        if (n >= 0) note(s.voice, s.root * Math.pow(2, s.scale[n % s.scale.length] / 12), at);
      }
      if (danger && i % 4 === 0) tone(70, 45, .2, .25, {at, bus:musicOut}); // heartbeat
      step++; nextAt += len;
    }
  }
  const setSong = name => { if (name !== song) { song = name; step = 0; } };
  const music = on => { musicOn = on; if (musicOut) musicOut.gain.value = on ? .55 : 0; };
  function tick(dt) {
    for (const [call, t] of Object.entries(timers)) if ((t.left -= dt) <= 0) { t.left = t.every * r(.6, 1.5); calls[call](r(.4, 1), r(-1, 1)); }
  }
  return {...calls, init, mute, ambient, tick_ambient:tick, playSong, setSong, music};
})();
