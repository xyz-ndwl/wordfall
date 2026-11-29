// Sound effects and background music, all synthesized with Web Audio. No audio files.
const { prefs, audio, Sfx, Music } = (() => {

const prefs = { sfx: true, music: true };

let ac = null, sfxBus = null, musicBus = null, noiseBuf = null;

// Browsers only allow audio after a user gesture, so the context is created on first use.
function audio() {
  if (ac) { if (ac.state === "suspended") ac.resume(); return ac; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    sfxBus = ac.createGain(); sfxBus.gain.value = .9; sfxBus.connect(ac.destination);
    musicBus = ac.createGain(); musicBus.gain.value = 0;
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2400;
    musicBus.connect(lp).connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * .5, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ac = null; }
  return ac;
}

function tone(bus, freq, t, dur, type = "sine", vol = .05, glideTo) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + .008);
  g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + .02);
}

function noise(bus, t, dur, vol, freq, type = "highpass") {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f).connect(g).connect(bus); s.start(t); s.stop(t + dur + .02);
}

const Sfx = {
  ok() { return prefs.sfx && audio(); },
  tick(n) { if (!this.ok()) return; tone(sfxBus, 660 + n * 35, ac.currentTime, .05, "triangle", .05); },
  clear() { if (!this.ok()) return; const t = ac.currentTime; tone(sfxBus, 784, t, .08, "triangle", .06); tone(sfxBus, 1175, t + .05, .12, "triangle", .05); },
  error() { if (!this.ok()) return; const t = ac.currentTime; tone(sfxBus, 196, t, .07, "square", .045); tone(sfxBus, 147, t + .07, .11, "square", .045); },
  ground() { if (!this.ok()) return; const t = ac.currentTime; tone(sfxBus, 150, t, .32, "sine", .22, 42); noise(sfxBus, t, .18, .12, 900, "lowpass"); },
  level() { if (!this.ok()) return; const t = ac.currentTime; [523, 659, 784, 1047].forEach((f, i) => tone(sfxBus, f, t + i * .07, .18, "triangle", .05)); },
  start() { if (!this.ok()) return; const t = ac.currentTime; tone(sfxBus, 440, t, .1, "triangle", .05); tone(sfxBus, 880, t + .08, .16, "triangle", .05); },
  count(n) { if (!this.ok()) return; tone(sfxBus, n ? 520 : 1040, ac.currentTime, n ? .12 : .25, "triangle", .06); },
  special() { if (!this.ok()) return; const t = ac.currentTime; [880, 1175, 1568].forEach((f, i) => tone(sfxBus, f, t + i * .05, .14, "sine", .05)); },
  boom() { if (!this.ok()) return; const t = ac.currentTime; tone(sfxBus, 110, t, .5, "sine", .25, 35); noise(sfxBus, t, .4, .2, 1200, "lowpass"); },
  boss() { if (!this.ok()) return; const t = ac.currentTime; tone(sfxBus, 98, t, .35, "sawtooth", .05); tone(sfxBus, 92, t + .3, .5, "sawtooth", .05); },
  click() { if (!this.ok()) return; const t = ac.currentTime; tone(sfxBus, 880, t, .05, "triangle", .045); tone(sfxBus, 1320, t + .03, .06, "sine", .025); },
  key() { if (!this.ok()) return; const t = ac.currentTime; tone(sfxBus, 700 + Math.random() * 250, t, .035, "triangle", .03); noise(sfxBus, t, .02, .03, 4000); },
  // the O landing on the loading screen: a thump plus a small bounce. Before the first click the browser
  // usually keeps audio locked; then this stays silent instead of playing late.
  land() {
    if (!prefs.sfx || !audio() || ac.state !== "running") return;
    const t = ac.currentTime;
    tone(sfxBus, 190, t, .24, "sine", .25, 55); noise(sfxBus, t, .09, .12, 1600, "lowpass"); tone(sfxBus, 560, t + .004, .07, "triangle", .05);
    tone(sfxBus, 140, t + .22, .12, "sine", .1, 70); tone(sfxBus, 700, t + .22, .05, "triangle", .025);
  },
  over() { if (!this.ok()) return; const t = ac.currentTime; [392, 330, 262, 196].forEach((f, i) => tone(sfxBus, f, t + i * .14, .3, "triangle", .06)); }
};

// Generative background loop: Am–F–C–G, bass + arpeggio + soft hats. Tempo rises with level.
const Music = {
  timer: null, step: 0, next: 0, playing: false,
  levelFn: () => 1, // the game sets this so the tempo follows the current level
  chords: [[57, 60, 64, 69], [53, 57, 60, 65], [48, 55, 60, 64], [55, 59, 62, 67]],
  arp: [0, 2, 1, 3, 2, 1, 3, 2],
  // vol: .5 while playing, lower on the menus. Calling start() again while playing just fades to the new volume.
  start(vol = .5) {
    if (!prefs.music || !audio()) return;
    musicBus.gain.cancelScheduledValues(ac.currentTime);
    musicBus.gain.setTargetAtTime(vol, ac.currentTime, .4);
    if (this.playing) return;
    this.playing = true;
    this.next = ac.currentTime + .06;
    this.timer = setInterval(() => this.schedule(), 25);
  },
  stop() {
    if (!this.playing) return;
    this.playing = false; clearInterval(this.timer);
    if (ac) musicBus.gain.setTargetAtTime(0, ac.currentTime, .15);
  },
  schedule() {
    const eighth = 60 / Math.min(150, 96 + this.levelFn() * 5) / 2;
    while (this.next < ac.currentTime + .12) { this.play(this.step, this.next, eighth); this.next += eighth; this.step++; }
  },
  play(step, t, len) {
    const ch = this.chords[Math.floor(step / 16) % 4], pos = step % 8;
    const hz = m => 440 * Math.pow(2, (m - 69) / 12);
    if (pos === 0 || pos === 3 || pos === 6) tone(musicBus, hz(ch[0] - 24), t, len * 2.2, "triangle", .11);
    const n = ch[this.arp[pos]] + (step % 16 >= 8 ? 12 : 0);
    tone(musicBus, hz(n), t, len * 1.6, "sine", .045);
    if (pos % 2 === 1) noise(musicBus, t, .03, .025, 7000);
    if (step % 16 === 0) ch.slice(1).forEach(m => tone(musicBus, hz(m), t, len * 14, "sine", .018));
  }
};

return { prefs, audio, Sfx, Music };
})();
