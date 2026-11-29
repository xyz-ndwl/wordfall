// Wordfall: the game itself. Screens, input, the game loop and canvas drawing.
// Flow: home → setup → count (3, 2, 1) → play ⇄ pause → dying (slow-mo) → over (results)
(() => {

const $ = id => document.getElementById(id);
const cv = $("cv"), ctx = cv.getContext("2d"), stage = $("stage"), field = $("field");
const MONO = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
const GROUND = 96;
let spawnTop = 60; // words appear just below the in-frame HUD row (measured when a run starts) // height of the city strip at the bottom (matches --ground in style.css)
const pick = a => a[Math.floor(Math.random() * a.length)];

// ---------- theme (sun / moon switch) ----------
const root = document.documentElement;
let mq = null; try { mq = matchMedia("(prefers-color-scheme: dark)"); } catch (e) {}
let theme = store.get("wordfall-theme");
if (theme !== "light" && theme !== "dark") theme = null;
let C = {}, dark = false;
const isDark = () => theme ? theme === "dark" : !!(mq && mq.matches);
// The canvas can't read CSS variables directly, so copy the theme colors into C.
function readColors() {
  const s = getComputedStyle(root);
  ["accent", "accent-ink", "text", "muted", "danger", "good", "line", "night", "ink", "sky-top", "sky-bottom", "city", "city-far", "city-near", "shop-glass", "window", "road", "road-line", "curb", "curb-front", "pole", "lamp", "crack"]
    .forEach(k => C[k.replace("-", "_")] = s.getPropertyValue("--" + k).trim());
  dark = isDark();
}
function applyTheme() {
  if (theme) root.dataset.theme = theme; else delete root.dataset.theme;
  $("themeBtn").setAttribute("aria-checked", isDark());
  readColors();
}
$("themeBtn").addEventListener("click", () => {
  theme = isDark() ? "light" : "dark";
  store.set("wordfall-theme", theme);
  applyTheme();
  Sfx.tick(isDark() ? 0 : 4);
});
if (mq) try { mq.addEventListener("change", applyTheme); } catch (e) {}
applyTheme();

function hex(c) {
  c = (c || "#000000").replace("#", "");
  if (c.length === 3) c = c.split("").map(x => x + x).join("");
  const n = parseInt(c.slice(0, 6), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
const rgba = (c, a) => `rgba(${hex(c).join(",")},${a})`;
function mix(a, b, k) { const A = hex(a), B = hex(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(",")})`; }

// ---------- canvas sizing ----------
let W = 0, H = 0, dpr = 1, scale = 1, stars = [], far = [], shops = [], clouds = [], lamps = [], trees = [];
const CURB = 18; // sidewalk height at the top of the street strip
function resize() {
  const r = stage.getBoundingClientRect();
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = r.width; H = r.height;
  cv.width = W * dpr; cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  scale = Math.max(0.75, Math.min(1.15, W / 700));
  stars = Array.from({ length: Math.round(W * H / 4500) }, () => ({ x: Math.random() * W, y: Math.random() * H * 0.8, r: Math.random() * 1.3 + .2, t: Math.random() * 6 }));
  clouds = Array.from({ length: 5 }, (_, i) => ({ x: Math.random() * W, y: 30 + i * ((H - GROUND) * .05) + Math.random() * 16, s: .6 + Math.random() * .7, v: 6 + Math.random() * 10 }));
  // The camera sits close to the street: tall buildings behind, a row of shops in front, sky only at the top.
  const fieldH = H - GROUND;
  far = []; let x = -20;
  while (x < W) {
    const w = 60 + Math.random() * 70, h = fieldH * (.5 + Math.random() * .32);
    const cols = Math.max(2, Math.floor((w - 16) / 16)), rows = Math.max(1, Math.floor((h - 16) / 20));
    far.push({ x, w, h, cols, rows, roof: Math.random(), lit: Array.from({ length: cols * rows }, () => Math.random() < .18) });
    x += w + 6 + Math.random() * 10;
  }
  shops = []; x = -30;
  while (x < W) {
    const w = 130 + Math.random() * 90, h = fieldH * (.24 + Math.random() * .14);
    const floors = Math.max(1, Math.floor((h - 72) / 34)), cols = Math.max(2, Math.floor((w - 20) / 40));
    shops.push({ x, w, h, floors, cols, awn: Math.floor(Math.random() * 4), open: Math.random() < .75, lit: Array.from({ length: floors * cols }, () => Math.random() < .5) });
    x += w + 4;
  }
  // streetlights along the sidewalk, trees in between (trees only show in daytime)
  const gap = Math.max(220, W / 5);
  lamps = []; for (let lx = gap * .5; lx < W; lx += gap) lamps.push(lx);
  // trees between the lamps: each gets its own size, shape and sway timing so they don't look stamped
  trees = lamps.map(lx => ({ x: lx + gap / 2, s: .85 + Math.random() * .35, kind: Math.random() < .5 ? 0 : 1, ph: Math.random() * 6 })).filter(tr => tr.x < W - 20);
}
window.addEventListener("resize", resize);

// ---------- settings (remembered between visits) ----------
const keep = (k, ok, d) => { const v = store.get(k); return ok.includes(v) ? v : d; };
let lang = keep("wordfall-lang", ["en", "tl"], "en");
let diff = keep("wordfall-diff", ["easy", "normal", "hard"], "normal");
let mode = keep("wordfall-mode", ["classic", "sprint", "zen"], "classic");
prefs.sfx = store.get("wordfall-sfx") !== "off";
prefs.music = store.get("wordfall-music") !== "off";

function showBest() { $("best").textContent = getBest(mode).toLocaleString(); $("best").parentElement.title = "Best score in " + MODES[mode].label; }
function seg(id, current, set) {
  const el = $(id);
  el.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x.dataset.v === current));
  el.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    el.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
    set(b.dataset.v); Sfx.tick(0);
  });
}
function showModeDesc() { $("modeDesc").textContent = MODES[mode].desc; }
seg("langSeg", lang, v => { lang = v; store.set("wordfall-lang", v); });
seg("diffSeg", diff, v => { diff = v; store.set("wordfall-diff", v); });
seg("modeSeg", mode, v => { mode = v; store.set("wordfall-mode", v); showModeDesc(); showBest(); });
showModeDesc(); showBest();

function syncToggles() {
  $("soundBtn").setAttribute("aria-pressed", prefs.sfx); $("soundBtn").title = "Sound effects: " + (prefs.sfx ? "on" : "off");
  $("musicBtn").setAttribute("aria-pressed", prefs.music); $("musicBtn").title = "Background music: " + (prefs.music ? "on" : "off");
}
$("soundBtn").addEventListener("click", () => { prefs.sfx = !prefs.sfx; store.set("wordfall-sfx", prefs.sfx ? "on" : "off"); syncToggles(); Sfx.tick(2); });
$("musicBtn").addEventListener("click", () => {
  prefs.music = !prefs.music; store.set("wordfall-music", prefs.music ? "on" : "off"); syncToggles();
  if (!prefs.music) Music.stop();
  else if (state === "play") Music.start();
  else menuMusic();
});
syncToggles();

// Softer music on the menus. Browsers block sound until the first click or key, so it starts then.
const MENU_STATES = ["home", "setup", "board", "over"], MENU_VOL = .22;
let audioUnlocked = false;
function menuMusic() { if (audioUnlocked && MENU_STATES.includes(state)) Music.start(MENU_VOL); }
function unlockAudio() { if (audioUnlocked) return; audioUnlocked = true; audio(); menuMusic(); }
document.addEventListener("pointerdown", unlockAudio, true);
document.addEventListener("keydown", unlockAudio, true);

// Click sound on every button, except the ones that already make their own sound.
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest("button"); if (!b) return;
  if (b.closest("#langSeg, #diffSeg, #modeSeg") || b.id === "soundBtn" || b.id === "themeBtn") return;
  Sfx.click();
});

// ---------- game state ----------
let S = null, state = "home", last = 0;
Music.levelFn = () => S && state === "play" ? S.level : 1;

function newGame() {
  const d = DIFF[diff], m = MODES[mode], lives = m.lives ? d.lives : 0;
  S = { words: [], parts: [], pops: [], target: null, score: 0, level: 1, cleared: 0, lives, maxLives: lives,
    combo: 0, bestCombo: 0, correct: 0, wrong: 0, time: 0, spawnT: .3, flash: 0, banner: 0, bannerText: "",
    d, m, mode, lang, diff, timeLeft: m.timer, slowT: 0, dying: 0, countT: 0, countN: 0, boss: null, bossDue: false,
    buckets: [0], missed: {}, end: "", cracks: [], lampGlow: 0 };
}
const speedLevel = () => S.mode === "zen" ? Math.min(S.level, 5) : S.level;
// Prefer words whose first letter isn't already on screen, so the first keypress picks one word.
function freshFrom(list) {
  const onScreen = new Set(S.words.map(w => w.text[0]));
  const free = list.filter(w => !onScreen.has(w[0]));
  return pick(free.length ? free : list);
}
function pickWord() {
  const pool = WORDS[lang], lv = S.level, r = Math.random();
  const bucket = lv < 3 ? (r < .65 ? "short" : "mid") : lv < 6 ? (r < .3 ? "short" : r < .8 ? "mid" : "long") : (r < .15 ? "short" : r < .55 ? "mid" : "long");
  return freshFrom(pool[bucket]);
}
function pickSpecial() {
  if (S.level < 3 || Math.random() > .12) return null;
  const pool = ["gold", "gold", "ice", "bomb"];
  if ((S.m.lives && S.lives < S.maxLives) || S.mode === "sprint") pool.push("heart", "heart");
  return pick(pool);
}
const WORD_PAD = 15; // space between the pill edge and the first letter
const wordFont = size => `600 ${Math.round(18 * scale * size)}px ${MONO}`;
function spawn(boss) {
  const text = boss ? freshFrom(BOSS[lang]) : pickWord();
  const size = boss ? 1.35 : 1;
  ctx.font = wordFont(size);
  const tw = ctx.measureText(text).width + WORD_PAD * 2;
  const x = 10 + Math.random() * Math.max(10, W - tw - 20);
  const base = (26 + speedLevel() * 5.5) * S.d.speed * (H / 500);
  const w = { text, x, y: spawnTop + 18 * scale * size, age: 0, w: tw, typed: 0, shake: 0, size, boss: !!boss, kind: boss ? null : pickSpecial(),
    speed: boss ? base * .42 : base * (.85 + Math.random() * .3) };
  S.words.push(w);
  if (boss) S.boss = w;
}

function handleChar(c) {
  if (state !== "play") return;
  c = c.toLowerCase();
  if (!/[a-z]/.test(c)) return;
  let t = S.target;
  if (!t) {
    const cand = S.words.filter(w => w.text[0] === c).sort((a, b) => b.y - a.y);
    if (!cand.length) return miss();
    t = S.target = cand[0];
  }
  if (t.text[t.typed] === c) {
    t.typed++; S.correct++; S.buckets[S.buckets.length - 1]++;
    if (t.typed === t.text.length) clearWord(t); else Sfx.tick(t.typed);
  } else { t.shake = .25; S.missed[t.text] = (S.missed[t.text] || 0) + 1; miss(); }
  updateTyped();
}
function backspace() {
  const t = S && S.target; if (state !== "play" || !t) return;
  t.typed = Math.max(0, t.typed - 1);
  if (!t.typed) S.target = null;
  updateTyped();
}
let errTimer = 0;
function miss() {
  S.wrong++; S.combo = 0; S.flash = .2;
  Sfx.error();
  const tb = $("typebar"); tb.classList.add("err"); clearTimeout(errTimer); errTimer = setTimeout(() => tb.classList.remove("err"), 220);
  updateHud();
}
function explode(w, color) {
  ctx.font = wordFont(w.size);
  let cx = w.x + WORD_PAD;
  for (const ch of w.text) {
    S.parts.push({ ch, size: w.size, x: cx, y: w.y, vx: (Math.random() - .5) * 220, vy: -80 - Math.random() * 160, life: .8, rot: 0, vr: (Math.random() - .5) * 8 });
    cx += ctx.measureText(ch).width;
  }
  for (let i = 0; i < 10; i++) S.parts.push({ dot: true, color, x: w.x + w.w / 2, y: w.y, vx: (Math.random() - .5) * 300, vy: (Math.random() - .5) * 300, life: .5 });
}
// A crack on the sidewalk where a word hit the ground. Fades out after a few seconds.
function addCrack(cx) {
  const lines = [];
  for (let i = 0; i < 4; i++) {
    let x = 0, y = 0; const pts = [[0, 0]], ang = (i / 4) * Math.PI + Math.random() * .6 - .1;
    for (let k = 0; k < 3; k++) { x += Math.cos(ang) * (5 + Math.random() * 7) + Math.random() * 4 - 2; y += Math.abs(Math.sin(ang)) * (2 + Math.random() * 4); pts.push([x, y]); }
    lines.push(pts);
  }
  S.cracks.push({ x: cx, life: 5, lines });
  if (S.cracks.length > 12) S.cracks.shift();
}
function banner(text, t = 1.6) { S.bannerText = text; S.banner = t; }
const comboMult = () => Math.min(5, 1 + Math.floor(S.combo / 8));
function clearWord(w) {
  S.combo++; S.bestCombo = Math.max(S.bestCombo, S.combo);
  let pts = w.text.length * 10 * comboMult();
  if (w.kind === "gold") pts *= 2;
  if (w.boss) pts *= 3;
  S.score += pts; S.cleared++;
  const sp = w.kind && SPECIAL[w.kind];
  explode(w, sp ? sp.color : C.good);
  S.pops.push({ text: "+" + pts.toLocaleString() + (comboMult() > 1 ? "  ×" + comboMult() : ""), x: w.x + w.w / 2, y: w.y - 14, life: .9, color: sp ? sp.color : C.accent });
  S.words.splice(S.words.indexOf(w), 1);
  S.target = null;

  if (w.boss) { S.boss = null; banner("Boss cleared!"); Sfx.level(); }
  else if (w.kind === "ice") { S.slowT = 3.5; banner("Slow motion", 1.2); Sfx.special(); }
  else if (w.kind === "bomb") {
    for (const o of S.words) { S.score += o.text.length * 5; explode(o, SPECIAL.bomb.color); }
    S.words.length = 0; S.boss = null; S.flash = .15;
    banner("Boom!", 1.2); Sfx.boom();
  } else if (w.kind === "heart") {
    if (S.m.lives) { S.lives = Math.min(S.maxLives, S.lives + 1); banner("+1 life", 1.2); }
    else { S.timeLeft += 5; banner("+5 seconds", 1.2); }
    Sfx.special();
  } else if (w.kind === "gold") { Sfx.special(); }

  // every 10 words: level up; every 5th level drops a boss word
  if (S.cleared % 10 === 0) {
    S.level++; S.lampGlow = 1.2; // streetlights flicker on level up
    if (S.level % 5 === 0) S.bossDue = true;
    else banner("Level " + S.level);
    if (!w.boss) Sfx.level();
  } else if (!w.kind && !w.boss) Sfx.clear();
  updateHud();
}

// ---------- input ----------
// Mobile keyboards send text through the hidden field; desktop keys are handled on keydown.
field.addEventListener("input", () => { const v = field.value; field.value = ""; for (const ch of v) handleChar(ch); });
document.addEventListener("keydown", e => {
  const inName = e.target === nameInput;
  const onBtn = e.target.closest && e.target.closest("button");
  if (e.key === "Escape") {
    if (state === "play" || state === "pause") { e.preventDefault(); togglePause(); }
    else if (state === "board") goHome();
    return;
  }
  // soft key sound when typing on the menus (including the name box); in play, words make their own sounds
  if (state !== "play" && (e.key.length === 1 || e.key === "Backspace") && !e.ctrlKey && !e.metaKey && !e.altKey) Sfx.key();
  if (inName) return;
  if (e.key === "Enter") {
    if (onBtn) return;
    e.preventDefault();
    if (state === "home") goSetup();
    else if (state === "setup" || state === "over") start();
    else if (state === "pause") togglePause();
    return;
  }
  if (state !== "play") return;
  if (e.key === "Backspace") { e.preventDefault(); backspace(); return; }
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    if (document.activeElement !== field) field.focus();
    handleChar(e.key);
  }
});
stage.addEventListener("pointerdown", () => { if (state === "play") field.focus(); });

// ---------- HUD ----------
function updateTyped() {
  const el = $("typed");
  // No visible type bar: the word itself shows your progress. Only a hint shows until the first correct letter.
  const show = (state === "count") || (state === "play" && S.correct === 0 && !S.target);
  el.innerHTML = show ? `<span class="hint">${state === "count" ? "Get ready…" : "Type the first letter of any word"}</span>` : "";
  $("typebar").classList.toggle("on", show);
}
const wpm = () => S.time > 3 ? Math.round((S.correct / 5) / (S.time / 60)) : 0;
const acc = () => { const t = S.correct + S.wrong; return t ? Math.round(S.correct / t * 100) : 100; };
function updateLives() {
  const el = $("lives"), lbl = $("livesLabel");
  if (S.m.timer) {
    const s = Math.ceil(S.timeLeft);
    lbl.textContent = "Time"; el.className = "lives txt";
    el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  } else if (!S.m.lives) {
    lbl.textContent = "Lives"; el.className = "lives txt"; el.textContent = "∞";
  } else {
    lbl.textContent = "Lives"; el.className = "lives";
    el.innerHTML = Array.from({ length: S.maxLives }, (_, i) => `<i class="${i < S.lives ? "" : "off"}"></i>`).join("");
  }
}
function updateHud() {
  $("score").textContent = S.score.toLocaleString();
  $("level").textContent = S.level;
  $("wpm").textContent = wpm();
  $("acc").textContent = acc() + "%";
  $("combo").textContent = "x" + comboMult() + (S.combo ? ` · ${S.combo}` : "");
  updateLives();
}

// ---------- screens and flow ----------
const SCREENS = ["homeScreen", "setupScreen", "boardScreen", "countScreen", "pauseScreen", "overScreen"];
function show(id) { SCREENS.forEach(s => $(s).hidden = s !== id); stage.dataset.state = document.body.dataset.state = state; }
function setPauseIcon() {
  const b = $("pauseBtn"), p = state === "pause";
  b.classList.toggle("paused", p); b.setAttribute("aria-label", p ? "Resume" : "Pause"); b.title = p ? "Resume" : "Pause";
}
function goHome() {
  state = "home"; show("homeScreen"); menuMusic(); demo(); setPauseIcon(); updateTyped(); renderTop3();
}
function goBoard() { state = "board"; show("boardScreen"); menuMusic(); renderBoard(); }
function goSetup() {
  state = "setup"; show("setupScreen"); menuMusic(); setPauseIcon(); updateTyped();
  if (!S || S.words.length === 0) demo();
  if (!nameInput.value) setTimeout(() => nameInput.focus(), 30); // Enter starts the run, so Start needs no focus
}
// The HUD row sits over the top of the frame, so new words appear just under it.
function measureSpawnTop() {
  const tb = $("topbar").getBoundingClientRect(), st = stage.getBoundingClientRect();
  spawnTop = Math.max(20, Math.round(tb.bottom - st.top + 10));
}
function start() {
  if (!checkName()) { if (state !== "setup") goSetup(); nameInput.focus(); return; }
  $("playingAs").textContent = playerName;
  newGame(); state = "count"; S.countT = 3; S.countN = 0;
  show("countScreen"); setPauseIcon(); updateHud(); updateTyped(); field.focus();
  measureSpawnTop();
  audio();
}
function setCount(n) {
  const el = $("countNum");
  el.textContent = n || "Go!";
  el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop");
  Sfx.count(n);
}
function togglePause() {
  if (state === "play") { state = "pause"; show("pauseScreen"); Music.stop(); }
  else if (state === "pause") { state = "play"; show(null); last = performance.now(); field.focus(); Music.start(); }
  setPauseIcon();
}
function startDying(reason) {
  S.end = reason || MODES[S.mode].title;
  state = "dying"; S.dying = 1.3; S.target = null; S.flash = .5;
  Music.stop(); Sfx.over(); updateTyped(); setPauseIcon();
}
function showResults() {
  state = "over"; show("overScreen"); menuMusic(); setPauseIcon();
  S.words.length = 0; S.target = null; // clear leftover words so they don't clutter the results
  const isBest = S.score > getBest(S.mode);
  if (isBest) { store.set(bestKey(S.mode), S.score); showBest(); }
  $("overTitle").textContent = S.end || MODES[S.mode].title;
  $("newBest").hidden = !isBest || S.score === 0;
  $("rScore").textContent = S.score.toLocaleString(); $("rLevel").textContent = S.level;
  $("rWpm").textContent = wpm(); $("rAcc").textContent = acc() + "%";
  $("rWords").textContent = S.cleared; $("rCombo").textContent = S.bestCombo;
  $("playingMode").textContent = `${MODES[S.mode].label} · ${DIFF_LABEL[S.diff]} · ${LANG_LABEL[S.lang]}`;
  const missed = Object.entries(S.missed).sort((a, b) => b[1] - a[1]).slice(0, 6);
  $("missBox").hidden = !missed.length;
  $("missChips").innerHTML = "";
  missed.forEach(([w, n]) => {
    const s = document.createElement("span"); s.textContent = w;
    if (n > 1) { const b = document.createElement("b"); b.textContent = "×" + n; s.appendChild(b); }
    $("missChips").appendChild(s);
  });
  updateTyped();
  requestAnimationFrame(drawChart);
  submitScore({ name: playerName, score: S.score, wpm: wpm(), acc: acc(), level: S.level, lang: S.lang, diff: S.diff, mode: S.mode });
}
// WPM per 5-second slice, drawn as a small area chart on the results card.
function drawChart() {
  const c = $("wpmChart"), g = c.getContext("2d");
  let pts = S.buckets.map(n => n * 2.4); // chars in 5s → words per minute
  if (S.time % 5 < 2 && pts.length > 1) pts = pts.slice(0, -1); // drop a too-short last slice
  const enough = pts.length >= 2 && Math.max(...pts) > 0; // nothing typed -> show a message, not a flat line
  c.hidden = !enough; $("chartEmpty").hidden = enough;
  if (!enough) return;
  const w = c.clientWidth, h = c.clientHeight, r = Math.min(window.devicePixelRatio || 1, 2);
  c.width = w * r; c.height = h * r; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
  const max = Math.max(20, ...pts) * 1.25, pad = 4;
  const X = i => pad + i * (w - pad * 2) / (pts.length - 1), Y = v => h - 14 - v / max * (h - 22);
  g.beginPath(); pts.forEach((v, i) => i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)));
  g.lineTo(X(pts.length - 1), h - 14); g.lineTo(X(0), h - 14); g.closePath();
  g.fillStyle = rgba(C.accent, .18); g.fill();
  g.beginPath(); pts.forEach((v, i) => i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)));
  g.strokeStyle = C.accent; g.lineWidth = 2; g.lineJoin = "round"; g.stroke();
  g.fillStyle = C.line; g.fillRect(0, h - 14, w, 1);
  const top = pts.indexOf(Math.max(...pts)), right = top > pts.length / 2;
  g.fillStyle = C.accent; g.beginPath(); g.arc(X(top), Y(pts[top]), 3.5, 0, 7); g.fill();
  g.font = `600 11px ${MONO}`; g.fillStyle = C.muted; g.textBaseline = "alphabetic";
  g.textAlign = "left"; g.fillText("0s", 0, h - 2);
  g.textAlign = "right"; g.fillText(Math.round(S.time) + "s", w, h - 2);
  g.textAlign = right ? "right" : "left";
  g.fillStyle = C.text; g.fillText("peak " + Math.round(pts[top]), X(top) + (right ? -8 : 8), Math.max(12, Y(pts[top]) + 4));
}

$("playBtn").onclick = goSetup;
$("backBtn").onclick = goHome;
$("startBtn").onclick = start;
$("againBtn").onclick = start;
$("resumeBtn").onclick = togglePause;
$("pauseBtn").onclick = togglePause;
$("endBtn").onclick = () => { if (state === "pause") { show(null); startDying("Run ended"); S.dying = .01; } };
$("menuBtn").onclick = goSetup;
$("quitBtn").onclick = $("homeBtn").onclick = goHome;
$("seeBoard").onclick = goBoard;
$("homeScores").onclick = goBoard;
$("boardBack").onclick = goHome;
document.addEventListener("visibilitychange", () => { if (document.hidden && state === "play") togglePause(); });

// ---------- loop ----------
function update(rdt) {
  let dt = rdt;
  if (state === "dying") {
    S.dying -= rdt; dt = rdt * .2; // slow motion before the results
    if (S.dying <= 0) return showResults();
  } else {
    S.time += dt;
    const bi = Math.floor(S.time / 5); while (S.buckets.length <= bi) S.buckets.push(0);
    if (S.m.timer) {
      const before = Math.ceil(S.timeLeft);
      S.timeLeft -= dt;
      if (Math.ceil(S.timeLeft) !== before) updateLives();
      if (S.timeLeft <= 0) { S.timeLeft = 0; updateLives(); return startDying(); }
    }
    if (S.bossDue && !S.boss) { S.bossDue = false; spawn(true); banner("Boss word!", 1.8); Sfx.boss(); }
    S.spawnT -= dt;
    if (S.spawnT <= 0) {
      spawn();
      S.spawnT = Math.max(.55, 2.3 - speedLevel() * .14) * S.d.spawn * (.8 + Math.random() * .4) * (S.boss ? 1.7 : 1);
    }
  }
  S.slowT = Math.max(0, S.slowT - dt);
  const slow = S.slowT > 0 ? .35 : 1;
  const ground = H - GROUND;
  for (let i = S.words.length - 1; i >= 0; i--) {
    const w = S.words[i];
    w.y += w.speed * slow * (w === S.target ? .9 : 1) * dt;
    w.age = (w.age || 0) + dt;
    w.shake = Math.max(0, w.shake - dt);
    if (w.y > ground && state === "play") {
      S.words.splice(i, 1);
      if (S.target === w) S.target = null;
      if (S.boss === w) S.boss = null;
      S.missed[w.text] = (S.missed[w.text] || 0) + 1;
      S.combo = 0; S.flash = .35;
      addCrack(w.x + w.w / 2);
      stage.classList.remove("shake"); void stage.offsetWidth; stage.classList.add("shake");
      Sfx.ground();
      if (S.m.lives) {
        S.lives = Math.max(0, S.lives - (w.boss ? 2 : 1));
        if (S.lives <= 0) { updateHud(); return startDying(); }
      }
      updateHud(); updateTyped();
    }
  }
  for (let i = S.parts.length - 1; i >= 0; i--) {
    const p = S.parts[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.life -= dt;
    if (p.rot !== undefined) p.rot += p.vr * dt;
    if (p.life <= 0) S.parts.splice(i, 1);
  }
  for (let i = S.pops.length - 1; i >= 0; i--) {
    const p = S.pops[i]; p.y -= 38 * dt; p.life -= dt;
    if (p.life <= 0) S.pops.splice(i, 1);
  }
  for (let i = S.cracks.length - 1; i >= 0; i--) { S.cracks[i].life -= rdt; if (S.cracks[i].life <= 0) S.cracks.splice(i, 1); }
  S.lampGlow = Math.max(0, S.lampGlow - rdt);
  S.flash = Math.max(0, S.flash - rdt);
  S.banner = Math.max(0, S.banner - dt);
  if (Math.floor(S.time * 2) !== Math.floor((S.time - dt) * 2)) $("wpm").textContent = wpm();
}

// ---------- drawing ----------
function roundRect(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function cloud(x, y, s) {
  ctx.beginPath();
  ctx.ellipse(x, y, 34 * s, 14 * s, 0, 0, 7);
  ctx.ellipse(x - 22 * s, y + 4 * s, 20 * s, 10 * s, 0, 0, 7);
  ctx.ellipse(x + 20 * s, y - 6 * s, 22 * s, 14 * s, 0, 0, 7);
  ctx.fill();
}
function drawSky(t, dt) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, C.sky_top); g.addColorStop(1, C.sky_bottom);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (dark) {
    for (const s of stars) {
      ctx.fillStyle = rgba(C.text, .25 + .35 * Math.sin(t * 1.5 + s.t));
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
    }
    const mx = W - Math.min(140, W * .14), my = 100; // moon (kept clear of the top-bar buttons)
    ctx.fillStyle = "rgba(243,238,221,.07)"; ctx.beginPath(); ctx.arc(mx, my, 40, 0, 7); ctx.fill();
    ctx.fillStyle = "#f3eedd"; ctx.beginPath(); ctx.arc(mx, my, 22, 0, 7); ctx.fill();
    ctx.fillStyle = C.sky_top; ctx.beginPath(); ctx.arc(mx + 9, my - 6, 19, 0, 7); ctx.fill();
  } else {
    const sx = W - Math.min(150, W * .15), sy = 100; // sun
    ctx.fillStyle = "rgba(255,226,150,.45)"; ctx.beginPath(); ctx.arc(sx, sy, 50 + Math.sin(t * 1.2) * 3, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffc24b"; ctx.beginPath(); ctx.arc(sx, sy, 28, 0, 7); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.85)";
    for (const c of clouds) {
      c.x += c.v * (dt || 0);
      if (c.x - 80 > W) c.x = -80;
      cloud(c.x, c.y, c.s);
    }
  }
  drawSkyLife(t, dt || 0);
  drawStreet(t, dt || 0);
}

// ---------- background life: traffic on the road, birds by day, shooting stars and a plane at night ----------
// All of it stays behind the buildings or down on the road, so it never covers the falling words.
const CALM = (() => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } })();
const CAR_COLORS = ["#e63946", "#3a86ff", "#2ec4b6", "#f4f1ea", "#8b5cf6", "#ff8c42", "#5c677d"];
const JEEP_COLORS = ["#d7dce5", "#f4f1ea", "#3a86ff", "#e63946"], JEEP_STRIPES = ["#e63946", "#3a86ff", "#ffd23f", "#2ec4b6"];
let cars = [], carsW = 0, laneT = [.4, 1.6], flock = null, birdT = 3, shoot = null, shootT = 2.5, plane = null, planeT = 8, winT = 0;

function spawnCar(lane, x) {
  const r = Math.random(), kind = r < .25 ? "jeep" : r < .42 ? "taxi" : "car";
  const dir = lane ? 1 : -1, len = kind === "jeep" ? 96 : 60, k = (lane ? 1 : .82) * Math.min(1, scale + .1);
  const half = len * k / 2, entry = dir > 0 ? -half - 10 : W + half + 10;
  // wait if the last car in this lane hasn't cleared the entry yet
  if (x === undefined && cars.some(c => c.lane === lane && Math.abs(c.x - entry) < c.len * c.k / 2 + half + 40)) return false;
  cars.push({ lane, dir, kind, k, len, x: x === undefined ? entry : x, v: (lane ? 105 : 78) + Math.random() * 20,
    color: kind === "taxi" ? "#ffc93c" : kind === "jeep" ? pick(JEEP_COLORS) : pick(CAR_COLORS), stripe: pick(JEEP_STRIPES) });
  return true;
}
function drawTraffic(dt, ground) {
  if (carsW !== W) { // new size: start with a couple of cars already on the road
    carsW = W; cars = [];
    if (!CALM) { spawnCar(0, W * (.2 + Math.random() * .25)); spawnCar(1, W * (.55 + Math.random() * .25)); }
  }
  if (!CALM) for (let l = 0; l < 2; l++) { laneT[l] -= dt; if (laneT[l] <= 0) laneT[l] = spawnCar(l) ? 1.8 + Math.random() * 3.6 : .4; }
  for (const c of cars) c.x += c.dir * c.v * dt;
  // no overtaking: a faster car slows to the speed of the one ahead
  for (const c of cars) for (const o of cars) {
    if (o === c || o.lane !== c.lane) continue;
    const need = (o.len * o.k + c.len * c.k) / 2 + 24, gap = (o.x - c.x) * c.dir;
    if (gap > 0 && gap < need) { c.x = o.x - c.dir * need; c.v = Math.min(c.v, o.v); }
  }
  cars = cars.filter(c => c.dir > 0 ? c.x - c.len * c.k / 2 < W + 20 : c.x + c.len * c.k / 2 > -20);
  const road = ground + CURB;
  for (const c of cars) if (c.lane === 0) drawCar(c, road + 31);
  for (const c of cars) if (c.lane === 1) drawCar(c, H - 7);
}
// Side view, drawn facing right with the wheels on y = 0, then flipped for cars going left.
function drawCar(c, base) {
  ctx.save(); ctx.translate(c.x, base); ctx.scale(c.dir * c.k, c.k);
  const L = c.len / 2, body = dark ? mix(c.color, C.ink, .4) : c.color;
  if (dark) { // headlight beam on the road ahead
    const g = ctx.createLinearGradient(L, 0, L + 95, 0);
    g.addColorStop(0, rgba(C.lamp, .32)); g.addColorStop(1, rgba(C.lamp, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(L - 2, -15); ctx.lineTo(L + 95, -27); ctx.lineTo(L + 95, 1); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = rgba("#000000", dark ? .35 : .2); ctx.beginPath(); ctx.ellipse(0, 0, L + 3, 3, 0, 0, 7); ctx.fill();
  const glass = dark ? rgba(C.window, .28) : "#cfe6f5";
  let w1, w2;
  if (c.kind === "jeep") {
    // jeepney: long body with color stripes, open window row under a flat roof, short hood in front
    ctx.fillStyle = body; roundRect(-L, -23, 2 * L - 12, 16, 3); ctx.fill();
    roundRect(L - 16, -18, 16, 11, 3); ctx.fill();
    ctx.fillStyle = dark ? rgba(C.window, .3) : "#2a2f3d"; ctx.fillRect(-L + 3, -34, 2 * L - 22, 11);
    ctx.fillStyle = body; for (let x = -L + 3; x < L - 20; x += 13) ctx.fillRect(x, -34, 2.5, 11);
    ctx.fillStyle = glass; ctx.fillRect(L - 19, -34, 5, 11);
    ctx.fillStyle = dark ? mix(c.stripe, C.ink, .35) : c.stripe; ctx.fillRect(-L - 2, -38, 2 * L - 14, 4); ctx.fillRect(-L, -16, 2 * L - 12, 2.5);
    ctx.fillStyle = dark ? mix("#ffd23f", C.ink, .35) : "#ffd23f"; ctx.fillRect(-L, -12.5, 2 * L - 12, 1.5);
    ctx.fillStyle = "#c9ced8"; ctx.fillRect(L - 9, -22, 2, 4); // hood ornament
    w1 = -L + 13; w2 = L - 16;
  } else {
    ctx.fillStyle = body; roundRect(-L, -19, 2 * L, 12, 4); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-L + 11, -18); ctx.lineTo(-L + 20, -30); ctx.lineTo(L - 22, -30); ctx.lineTo(L - 11, -18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = glass; ctx.beginPath();
    ctx.moveTo(-L + 16, -19); ctx.lineTo(-L + 22, -27.5); ctx.lineTo(-2, -27.5); ctx.lineTo(-2, -19);
    ctx.moveTo(1, -19); ctx.lineTo(1, -27.5); ctx.lineTo(L - 23, -27.5); ctx.lineTo(L - 15, -19); ctx.fill();
    ctx.fillStyle = rgba("#ffffff", dark ? .1 : .3); ctx.fillRect(-L + 3, -16, 2 * L - 6, 1.5);
    if (c.kind === "taxi") { ctx.fillStyle = dark ? "#ffe08a" : "#2b2b33"; roundRect(-7, -35, 14, 5, 1.5); ctx.fill(); }
    w1 = -L + 14; w2 = L - 14;
  }
  for (const wx of [w1, w2]) {
    ctx.fillStyle = "#1a1a22"; ctx.beginPath(); ctx.arc(wx, -6, 6, 0, 7); ctx.fill();
    ctx.fillStyle = "#9aa3b5"; ctx.beginPath(); ctx.arc(wx, -6, 2.4, 0, 7); ctx.fill();
  }
  ctx.fillStyle = "#fff3c4"; ctx.fillRect(L - 3, -17, 3, 4);
  ctx.fillStyle = "#ff4d5e"; ctx.fillRect(-L, -17, 3, 4);
  if (dark) {
    for (const [x, col] of [[L, C.lamp], [-L, "#ff4d5e"]]) {
      const g = ctx.createRadialGradient(x, -15, 0, x, -15, 12);
      g.addColorStop(0, rgba(col, .55)); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, -15, 12, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
}
function drawSkyLife(t, dt) {
  const skyH = (H - GROUND) * .32;
  if (!dark) {
    // a small flock of birds in a V, flapping, every 8 to 16 seconds
    if (!flock) {
      birdT -= dt;
      if (birdT <= 0 && !CALM) {
        const d = Math.random() < .5 ? 1 : -1, n = 3 + Math.floor(Math.random() * 3);
        flock = { d, x: d > 0 ? -70 : W + 70, y: 40 + Math.random() * skyH, v: 42 + Math.random() * 22,
          b: Array.from({ length: n }, (_, i) => ({ dx: -Math.ceil(i / 2) * 17, dy: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 9, ph: Math.random() * 6, s: .8 + Math.random() * .4 })) };
      }
    } else {
      flock.x += flock.d * flock.v * dt;
      ctx.strokeStyle = rgba(C.text, .5); ctx.lineWidth = 1.6; ctx.lineCap = "round";
      for (const b of flock.b) {
        const x = flock.x + b.dx * flock.d, y = flock.y + b.dy + Math.sin(t * 2 + b.ph) * 2, f = (2 + Math.sin(t * 9 + b.ph) * 3.5) * b.s, s = 7 * b.s;
        ctx.beginPath(); ctx.moveTo(x - s, y - f); ctx.quadraticCurveTo(x - s * .4, y - 2, x, y); ctx.quadraticCurveTo(x + s * .4, y - 2, x + s, y - f); ctx.stroke();
      }
      if (flock.d > 0 ? flock.x - 80 > W : flock.x + 80 < 0) { flock = null; birdT = 8 + Math.random() * 8; }
    }
    return;
  }
  // shooting star every 4 to 10 seconds
  if (!shoot) {
    shootT -= dt;
    if (shootT <= 0 && !CALM) {
      const d = Math.random() < .5 ? 1 : -1;
      shoot = { x: W * (.15 + Math.random() * .7), y: 20 + Math.random() * skyH, d, life: 0, dur: .8 + Math.random() * .4 };
    }
  } else {
    shoot.life += dt;
    const p = shoot.life / shoot.dur, hx = shoot.x + shoot.d * p * 260, hy = shoot.y + p * 110, len = 70 * Math.sin(Math.min(1, p) * Math.PI);
    const tx = hx - shoot.d * len * .92, ty = hy - len * .39;
    const g = ctx.createLinearGradient(hx, hy, tx, ty);
    g.addColorStop(0, rgba("#ffffff", .9 * (1 - p * .6))); g.addColorStop(1, rgba("#ffffff", 0));
    ctx.strokeStyle = g; ctx.lineWidth = 1.8; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
    if (p >= 1) { shoot = null; shootT = 4 + Math.random() * 6; }
  }
  // a plane crossing high up with blinking lights, every 18 to 30 seconds
  if (!plane) {
    planeT -= dt;
    if (planeT <= 0 && !CALM) { const d = Math.random() < .5 ? 1 : -1; plane = { d, x: d > 0 ? -20 : W + 20, y: 30 + Math.random() * skyH * .6 }; }
  } else {
    plane.x += plane.d * 34 * dt;
    ctx.fillStyle = rgba("#ffffff", .7); ctx.beginPath(); ctx.arc(plane.x, plane.y, 1.4, 0, 7); ctx.fill();
    if ((t % 1.1) < .18) {
      const g = ctx.createRadialGradient(plane.x - plane.d * 6, plane.y, 0, plane.x - plane.d * 6, plane.y, 7);
      g.addColorStop(0, rgba("#ff4d5e", .95)); g.addColorStop(1, rgba("#ff4d5e", 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(plane.x - plane.d * 6, plane.y, 7, 0, 7); ctx.fill();
    }
    if (plane.d > 0 ? plane.x - 20 > W : plane.x + 20 < 0) { plane = null; planeT = 18 + Math.random() * 12; }
  }
  // now and then someone turns a light on or off in the tall buildings
  winT -= dt;
  if (winT <= 0 && far.length && !CALM) {
    const b = pick(far), i = Math.floor(Math.random() * b.lit.length);
    b.lit[i] = !b.lit[i] ? Math.random() < .7 : false;
    winT = .25 + Math.random() * .6;
  }
}

// Buildings, sidewalk, road and streetlights. Words "land" on the sidewalk line (H - GROUND).
function drawStreet(t, dt) {
  const ground = H - GROUND;
  // back layer: tall buildings with small windows
  for (const b of far) {
    const top = ground - b.h, cw = (b.w - 16) / b.cols;
    ctx.fillStyle = C.city_far; ctx.fillRect(b.x, top, b.w, b.h);
    ctx.fillRect(b.x + b.w * (.15 + b.roof * .5), top - 10, b.w * .2, 10); // rooftop box
    ctx.fillStyle = rgba(C.window, dark ? .45 : .4);
    for (let r = 0; r < b.rows; r++) for (let c = 0; c < b.cols; c++)
      if (!dark || b.lit[r * b.cols + c]) ctx.fillRect(b.x + 8 + c * cw + cw / 2 - 2.5, top + 12 + r * 20, 5, 8);
  }
  // front layer: a row of shops with upper-floor windows, striped awnings and glass storefronts
  const AWN = ["#e63946", "#2ec4b6", "#ffd23f", "#3a86ff"];
  for (const s of shops) {
    const top = ground - s.h, cw = (s.w - 20) / s.cols;
    ctx.fillStyle = C.city_near; ctx.fillRect(s.x, top, s.w, s.h);
    for (let f = 0; f < s.floors; f++) for (let c = 0; c < s.cols; c++) {
      ctx.fillStyle = dark ? (s.lit[f * s.cols + c] ? rgba(C.window, .5) : rgba(C.ink, .7)) : C.shop_glass;
      ctx.fillRect(s.x + 16 + c * cw, top + 14 + f * 34, cw - 12, 20);
    }
    const ay = ground - 60, col = dark ? mix(AWN[s.awn], C.ink, .4) : AWN[s.awn];
    ctx.fillStyle = col; ctx.fillRect(s.x + 4, ay, s.w - 8, 14);
    ctx.fillStyle = rgba("#ffffff", dark ? .18 : .65);
    for (let k = s.x + 12; k < s.x + s.w - 12; k += 16) ctx.fillRect(k, ay, 8, 14);
    ctx.fillStyle = col;
    for (let k = s.x + 8; k < s.x + s.w - 6; k += 8) { ctx.beginPath(); ctx.arc(k, ay + 14, 4, 0, Math.PI); ctx.fill(); }
    const gy = ay + 20, gh = ground - gy;
    ctx.fillStyle = dark ? (s.open ? rgba(C.window, .32) : rgba(C.ink, .75)) : C.shop_glass;
    ctx.fillRect(s.x + 12, gy, s.w - 50, gh);
    ctx.fillStyle = dark ? rgba(C.ink, .85) : mix(C.city_near, "#000000", .25);
    ctx.fillRect(s.x + s.w - 32, gy + 2, 20, gh - 2);
    if (dark && s.open) { ctx.fillStyle = rgba(C.window, .1); ctx.fillRect(s.x + 12, ground, s.w - 50, CURB - 4); } // light spilling onto the sidewalk
  }
  // red danger glow just above the ground
  const dz = ctx.createLinearGradient(0, ground - 90, 0, ground);
  dz.addColorStop(0, rgba(C.danger, 0)); dz.addColorStop(1, rgba(C.danger, dark ? .14 : .1));
  ctx.fillStyle = dz; ctx.fillRect(0, ground - 90, W, 90);
  // sidewalk (top face + curb edge), then the road with dashed lane lines
  ctx.fillStyle = C.curb; ctx.fillRect(0, ground, W, CURB - 4);
  ctx.fillStyle = rgba(C.curb_front, .7); for (let x = 20; x < W; x += 46) ctx.fillRect(x, ground, 1.5, CURB - 4); // paving joints
  ctx.fillStyle = C.curb_front; ctx.fillRect(0, ground + CURB - 4, W, 4);
  ctx.fillStyle = C.road; ctx.fillRect(0, ground + CURB, W, H - ground - CURB);
  ctx.fillStyle = C.road_line;
  const ly = ground + CURB + (GROUND - CURB) / 2 - 2;
  for (let x = 12; x < W; x += 72) { roundRect(x, ly, 38, 4, 2); ctx.fill(); }
  drawTraffic(dt, ground);
  for (const tr of trees) drawTree(tr, ground, t);
  // streetlights: on at night (soft light beam, a pool of light on the sidewalk, a halo), off in daytime;
  // they flicker on level up
  const glow = S && S.lampGlow ? 1 + S.lampGlow * (.5 + .5 * Math.sin(t * 45)) : 1;
  const hy = ground - 112, beamH = ground + CURB + 34 - hy;
  for (const lx of lamps) {
    const hx = lx + 18;
    if (dark) {
      const spr = lampBeam(beamH), sw = spr.width / dpr, sh = spr.height / dpr;
      ctx.globalAlpha = Math.min(1, .85 * glow);
      ctx.drawImage(spr, hx - sw / 2, hy - 6, sw, sh);
      ctx.globalAlpha = 1;
      // pool of light where the beam hits the sidewalk
      ctx.save(); ctx.translate(hx, ground + CURB * .5); ctx.scale(1, .2);
      const pg = ctx.createRadialGradient(0, 0, 0, 0, 0, 96);
      pg.addColorStop(0, rgba(C.lamp, Math.min(.6, .34 * glow))); pg.addColorStop(1, rgba(C.lamp, 0));
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(0, 0, 96, 0, 7); ctx.fill(); ctx.restore();
    }
    ctx.fillStyle = C.pole; ctx.fillRect(lx - 1.5, hy, 3, ground - hy);
    ctx.strokeStyle = C.pole; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(lx, hy + 2); ctx.quadraticCurveTo(lx + 7, hy - 6, hx, hy); ctx.stroke();
    ctx.fillStyle = C.lamp; ctx.beginPath(); ctx.ellipse(hx, hy + 2, 6, 3.5, 0, 0, 7); ctx.fill();
    if (dark) { // soft halo around the bulb
      const hg = ctx.createRadialGradient(hx, hy + 2, 0, hx, hy + 2, 30);
      hg.addColorStop(0, rgba(C.lamp, Math.min(.7, .42 * glow))); hg.addColorStop(1, rgba(C.lamp, 0));
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy + 2, 30, 0, 7); ctx.fill();
    }
  }
}
// A street tree: planter box and shadow on the sidewalk, a tapered trunk with a small branch, and a canopy
// in three shades (dark underneath, mid, light highlight on top) that sways gently. At night the top catches lamp light.
const TREE_COLORS = {
  day:   { trunk: "#7a5a3c", trunkDark: "#5f4530", leaf: ["#3f8a4f", "#5fae6b", "#8fd08f"], box: "#8d95a3", boxTop: "#a9b0bc" },
  night: { trunk: "#2a2238", trunkDark: "#1d1828", leaf: ["#0d1f26", "#15303a", "#21464f"], box: "#2b3048", boxTop: "#3a405c" }
};
function drawTree(tr, ground, t) {
  const c = dark ? TREE_COLORS.night : TREE_COLORS.day, s = tr.s, x = tr.x;
  const sway = Math.sin(t * .8 + tr.ph) * 1.6 * s; // canopy drifts a couple of pixels
  // shadow + planter box on the sidewalk
  ctx.fillStyle = rgba("#000000", dark ? .3 : .14);
  ctx.beginPath(); ctx.ellipse(x + 4, ground + 6, 26 * s, 4.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = c.box; roundRect(x - 15 * s, ground - 3, 30 * s, 9, 2); ctx.fill();
  ctx.fillStyle = c.boxTop; ctx.fillRect(x - 15 * s, ground - 3, 30 * s, 2.5);
  // trunk (tapered) with a small branch
  const top = ground - 46 * s;
  ctx.fillStyle = c.trunk;
  ctx.beginPath(); ctx.moveTo(x - 3.5 * s, ground - 2); ctx.lineTo(x + 3.5 * s, ground - 2); ctx.lineTo(x + 2 * s + sway * .3, top); ctx.lineTo(x - 2 * s + sway * .3, top); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = c.trunk; ctx.lineWidth = 2.5 * s; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(x + 1, ground - 26 * s); ctx.quadraticCurveTo(x + 8 * s, ground - 32 * s, x + 11 * s + sway * .5, ground - 40 * s); ctx.stroke();
  ctx.fillStyle = c.trunkDark; ctx.fillRect(x - 3.5 * s, ground - 2 - 10 * s, 7 * s, 3); // planter rim shadow on the trunk
  // canopy blobs: [dx, dy, r] relative to the canopy center
  const cx = x + sway, cy = ground - (tr.kind ? 66 : 58) * s;
  const blobs = tr.kind
    ? [[0, 6, 15], [-11, -2, 13], [11, -1, 12], [0, -14, 14], [-6, -26, 11], [6, -24, 10]]   // taller, oval tree
    : [[0, 2, 21], [-17, 9, 14], [16, 10, 13], [-8, -12, 14], [9, -10, 13]];                // round tree
  const layer = (shade, dy, k) => {
    ctx.fillStyle = shade; ctx.beginPath();
    for (const [dx, by, r] of blobs) { ctx.moveTo(cx + dx * s + r * s * k, cy + (by + dy) * s); ctx.arc(cx + dx * s, cy + (by + dy) * s, r * s * k, 0, 7); }
    ctx.fill();
  };
  layer(c.leaf[0], 3, 1);       // dark underside
  layer(c.leaf[1], 0, .92);     // main canopy
  // light highlight on the upper-left of each blob
  ctx.fillStyle = c.leaf[2]; ctx.globalAlpha = dark ? .55 : .7; ctx.beginPath();
  for (const [dx, by, r] of blobs) { const hx = cx + (dx - r * .3) * s, hy = cy + (by - r * .35) * s, hr = r * .45 * s; ctx.moveTo(hx + hr, hy); ctx.arc(hx, hy, hr, 0, 7); }
  ctx.fill(); ctx.globalAlpha = 1;
  if (dark) { // warm lamp light catching the top of the canopy
    const g = ctx.createRadialGradient(cx, cy - 18 * s, 0, cx, cy - 18 * s, 34 * s);
    g.addColorStop(0, rgba(C.lamp, .16)); g.addColorStop(1, rgba(C.lamp, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy - 18 * s, 34 * s, 0, 7); ctx.fill();
  }
}
// The light beam is drawn once into an offscreen canvas (blurred edges, fading downward) and reused every frame.
let beamCanvas = null, beamKey = "";
function lampBeam(h) {
  const key = `${C.lamp}|${Math.round(h)}|${dpr}`;
  if (beamCanvas && beamKey === key) return beamCanvas;
  const spread = 82, pad = 26, w = spread * 2 + pad * 2, hh = h + pad, cx = w / 2;
  const c = document.createElement("canvas"); c.width = Math.ceil(w * dpr); c.height = Math.ceil(hh * dpr);
  const g = c.getContext("2d"); g.scale(dpr, dpr);
  const cone = (half, alpha, blur) => {
    const grad = g.createLinearGradient(0, 6, 0, h);
    grad.addColorStop(0, rgba(C.lamp, alpha)); grad.addColorStop(.4, rgba(C.lamp, alpha * .45)); grad.addColorStop(1, rgba(C.lamp, 0));
    g.filter = `blur(${blur}px)`; g.fillStyle = grad;
    g.beginPath(); g.moveTo(cx - 5, 6); g.lineTo(cx + 5, 6); g.lineTo(cx + half, h); g.lineTo(cx - half, h); g.closePath(); g.fill();
  };
  cone(spread, .4, 12); // wide, very soft outer beam
  cone(spread * .5, .42, 7); // brighter core
  g.filter = "none";
  beamCanvas = c; beamKey = key;
  return c;
}
function drawCracks() {
  const y0 = H - GROUND + 2;
  ctx.strokeStyle = C.crack; ctx.lineWidth = 1.6; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const c of S.cracks) {
    ctx.globalAlpha = Math.min(1, c.life / 1.5) * .85;
    for (const pts of c.lines) {
      ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(c.x + px, y0 + py) : ctx.moveTo(c.x + px, y0 + py)); ctx.stroke();
      ctx.beginPath(); pts.forEach(([px, py], i) => i ? ctx.lineTo(c.x - px, y0 + py) : ctx.moveTo(c.x - px, y0 + py)); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
// Falling word as a frosted glass pill: tinted glass, a bright rim, a soft top highlight and a shadow.
// States: normal, target (amber), special (its own color, pulsing glow), boss (red, bigger), danger (red rim near the ground).
function drawWord(w, t, ground) {
  ctx.globalAlpha = w.age === undefined ? 1 : Math.min(1, w.age / .3); // new words fade in under the HUD
  const fs = Math.round(18 * scale * w.size);
  ctx.font = wordFont(w.size);
  const isT = w === S.target, sp = w.kind && SPECIAL[w.kind];
  const danger = Math.max(0, (w.y - (ground - 140)) / 140);
  const sx = w.shake ? Math.sin(w.shake * 80) * 3 : 0;
  const h = fs + 16, x = w.x + sx, y = w.y, top = y - h / 2, r = h / 2;
  const tint = isT ? C.accent : sp ? sp.color : w.boss ? C.danger : null;

  // glass body with a drop shadow (or a colored glow for target / special words)
  if (tint) { ctx.shadowColor = rgba(tint, sp && !isT ? .55 + .25 * Math.sin(t * 6) : .5); ctx.shadowBlur = 18; }
  else { ctx.shadowColor = rgba("#000000", dark ? .45 : .18); ctx.shadowBlur = 14; ctx.shadowOffsetY = 4; }
  roundRect(x, top, w.w, h, r);
  ctx.fillStyle = dark ? rgba(C.ink, .58) : rgba("#ffffff", .62); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  if (tint) { ctx.fillStyle = rgba(tint, dark ? .2 : .18); ctx.fill(); }
  // frosted sheen: lighter at the top, fading down
  const g = ctx.createLinearGradient(0, top, 0, top + h);
  g.addColorStop(0, rgba("#ffffff", dark ? .16 : .5)); g.addColorStop(.55, rgba("#ffffff", dark ? .04 : .12)); g.addColorStop(1, rgba("#ffffff", 0));
  ctx.fillStyle = g; ctx.fill();
  // rim
  ctx.lineWidth = tint ? 1.6 : 1;
  ctx.strokeStyle = tint ? tint : danger > .3 ? rgba(C.danger, Math.min(1, .4 + danger)) : dark ? rgba("#ffffff", .3) : rgba(C.text, .14);
  ctx.stroke();
  if (!dark && !tint) { roundRect(x + 1, top + 1, w.w - 2, h - 2, r - 1); ctx.strokeStyle = rgba("#ffffff", .9); ctx.stroke(); }

  // letters: typed ones in amber, the rest turn red as the word nears the ground
  let cx = x + WORD_PAD;
  for (let i = 0; i < w.text.length; i++) {
    const ch = w.text[i];
    ctx.fillStyle = i < w.typed ? C.accent : danger > .3 ? mix(C.text, C.danger, Math.min(1, danger)) : C.text;
    ctx.fillText(ch, cx, y + 1);
    cx += ctx.measureText(ch).width;
  }
  if (sp || w.boss) { // small tag pill on the corner: x2, slow, boom, +1, boss
    const tag = w.boss ? "boss" : sp.tag, col = w.boss ? C.danger : sp.color;
    ctx.font = `700 ${Math.round(10 * scale)}px ${MONO}`;
    const pw = ctx.measureText(tag).width + 10, ph = Math.round(14 * scale);
    const px = x + w.w - pw - 8, py = top - ph / 2;
    ctx.fillStyle = col; roundRect(px, py, pw, ph, ph / 2); ctx.fill();
    ctx.fillStyle = w.boss || w.kind === "bomb" ? "#ffffff" : "#10162e";
    ctx.fillText(tag, px + 5, py + ph / 2 + 1);
  }
}
function draw(now, dt) {
  const t = now / 1000;
  drawSky(t, dt);
  if (!S) return;
  const ground = H - GROUND;
  drawCracks();
  if (S.slowT > 0) { ctx.fillStyle = rgba(SPECIAL.ice.color, Math.min(.12, S.slowT * .05)); ctx.fillRect(0, 0, W, H); }
  ctx.textBaseline = "middle";
  for (const w of S.words) drawWord(w, t, ground);
  for (const p of S.parts) {
    ctx.globalAlpha = Math.max(0, p.life / .8);
    if (p.dot) { ctx.fillStyle = p.color || C.good; ctx.fillRect(p.x, p.y, 3, 3); }
    else { ctx.font = wordFont(p.size || 1); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = C.accent; ctx.fillText(p.ch, 0, 0); ctx.restore(); }
  }
  ctx.font = `700 ${Math.round(14 * scale)}px ${MONO}`; ctx.textAlign = "center";
  for (const p of S.pops) { ctx.globalAlpha = Math.max(0, p.life / .9); ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y); }
  ctx.textAlign = "left"; ctx.globalAlpha = 1;
  if (S.flash > 0) { ctx.fillStyle = rgba(C.danger, Math.min(.35, S.flash * .4)); ctx.fillRect(0, 0, W, H); }
  if (state === "dying") { ctx.fillStyle = rgba(C.ink, Math.min(.45, (1.3 - S.dying) * .4)); ctx.fillRect(0, 0, W, H); }
  if (S.banner > 0 && S.bannerText) {
    ctx.font = `800 ${Math.round(36 * scale)}px "Bricolage Grotesque", system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.fillStyle = rgba(C.accent, Math.min(1, S.banner) * .6);
    ctx.fillText(S.bannerText, W / 2, H * .42); ctx.textAlign = "left";
  }
}

// ---------- player name ----------
const BLOCKED = ["fuck","shit","bitch","cunt","nigg","fag","dick","pussy","puta","gago","tangina","tang ina","ulol","bobo","tanga","kupal","pakyu","titi","pepe","kantot","burat"];
let playerName = store.get("wordfall-name") || "";
const nameInput = $("playerName"), nameErr = $("nameErr");
nameInput.value = playerName;
function nameProblem(n) {
  if (n.length < 2) return "Enter a name with at least 2 characters.";
  if (!/^[\p{L}\p{N} ._-]+$/u.test(n)) return "Use letters, numbers, spaces, dots, dashes or underscores.";
  const flat = n.toLowerCase().replace(/[^a-z]/g, "");
  if (BLOCKED.some(w => flat.includes(w.replace(/\s/g, "")))) return "Pick a different name.";
  return "";
}
function checkName() {
  const n = nameInput.value.trim().replace(/\s+/g, " ");
  const p = nameProblem(n);
  nameErr.textContent = p;
  nameInput.setAttribute("aria-invalid", p ? "true" : "false");
  if (p) { Sfx.error(); return false; }
  playerName = n; nameInput.value = n; store.set("wordfall-name", n);
  return true;
}
nameInput.addEventListener("input", () => { if (nameErr.textContent) { nameErr.textContent = ""; nameInput.setAttribute("aria-invalid", "false"); } });
nameInput.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); start(); } });

// ---------- demo words drifting behind the menus ----------
function demo() {
  newGame(); resize();
  // placed along the left and right edges so they never sit behind the logo; narrow screens get fewer, near the top
  const spots = W < 420 ? [] : W < 640 ? [["pixel", .06, .08], ["orbit", .64, .06, "gold"]]
    : [["pixel", .05, .14], ["keyboard", .1, .5], ["orbit", .76, .36, "gold"], ["bituin", .72, .62], ["sky", .3, .05]];
  spots.forEach(([tx, fx, fy, kind], i) => {
    ctx.font = wordFont(1);
    const w = ctx.measureText(tx).width + WORD_PAD * 2;
    S.words.push({ text: tx, kind: kind || null, size: 1, boss: false, x: Math.min(W - w - 10, fx * W), y: fy * (H - GROUND), w, typed: i === 1 ? 3 : 0, speed: W < 640 ? 0 : 10 + i * 3, shake: 0 }); // still on phones so they never drift over the title
  });
  S.target = S.words[1];
  updateHud();
}

function tick(now) {
  // clamp to 0..50ms: frame timestamps can be slightly older than performance.now() (e.g. right after resume)
  const dt = Math.max(0, Math.min(.05, (now - last) / 1000 || 0)); last = Math.max(last, now);
  if (stage.dataset.state !== state) stage.dataset.state = document.body.dataset.state = state; // CSS shows/hides the HUD and type bar from this
  if (state === "play" || state === "dying") update(dt);
  else if (state === "count") {
    S.countT -= dt;
    const n = Math.max(0, Math.ceil(S.countT));
    if (n !== S.countN) { S.countN = n; setCount(n); }
    if (S.countT <= -0.35) { state = "play"; show(null); updateTyped(); setPauseIcon(); Sfx.start(); Music.start(); field.focus(); }
  }
  else if ((state === "home" || state === "setup") && S) for (const w of S.words) { w.y += w.speed * dt * .4; if (w.y > H - GROUND - 20) w.y = -10; }
  draw(now, state === "pause" || state === "over" ? 0 : dt);
}
function frame(now) { tick(now); requestAnimationFrame(frame); }

// ---------- splash: shown until fonts are ready (at least ~1s, at most ~2s) ----------
const splashStart = performance.now();
// thump when the O lands (70% into its 1.1s drop)
{
  const drop = document.querySelector("#splash .ot"), anim = drop && drop.getAnimations && drop.getAnimations()[0];
  if (drop && !matchMedia("(prefers-reduced-motion: reduce)").matches)
    setTimeout(() => Sfx.land(), Math.max(0, 770 - (anim ? +anim.currentTime || 0 : 0)));
}
function hideSplash() {
  const sp = $("splash"); if (!sp || sp.classList.contains("out")) return;
  setTimeout(() => { sp.classList.add("out"); setTimeout(() => sp.remove(), 450); }, Math.max(0, 1100 - (performance.now() - splashStart)));
}

// ?debug in the URL exposes game state for testing in the console.
if (/[?&]debug\b/.test(location.search)) window.__wf = { get S() { return S; }, get state() { return state; }, type: s => { for (const c of s) handleChar(c); },
  // run the game for `sec` seconds without waiting for the screen (useful when the tab is in the background)
  step: (sec, fps = 30) => { let t = last; for (let i = 0; i < sec * fps; i++) { t += 1000 / fps; tick(t); } } };

initLeaderboard(() => playerName);
demo(); renderBoard(); updateTyped();
Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise(r => setTimeout(r, 2000))])
  .then(() => { resize(); demo(); hideSplash(); });
requestAnimationFrame(frame);
})();
