// Game settings shared by every module: difficulties, modes, special words, labels, saved data.

const DIFF = {
  easy:   { speed: 0.75, spawn: 1.3,  lives: 7 },
  normal: { speed: 1,    spawn: 1,    lives: 5 },
  hard:   { speed: 1.35, spawn: 0.75, lives: 3 }
};

const MODES = {
  classic: { label: "Classic", lives: true,  timer: 0,  title: "Game over",    desc: "Limited lives. Words fall faster every level." },
  sprint:  { label: "Sprint",  lives: false, timer: 60, title: "Time's up",    desc: "60 seconds, no lives. Clear as many words as you can." },
  zen:     { label: "Zen",     lives: false, timer: 0,  title: "Session done", desc: "No lives, no timer. Practice at your own pace. Esc to end." }
};

// Special words show up from level 3. Each one does something when you clear it.
const SPECIAL = {
  gold:  { tag: "x2",   color: "#f5b82e" }, // double points
  ice:   { tag: "slow", color: "#4cc3f0" }, // slows every word for a few seconds
  bomb:  { tag: "boom", color: "#ff5f73" }, // clears the whole sky
  heart: { tag: "+1",   color: "#ff7aa8" }  // +1 life (Classic) or +5 seconds (Sprint)
};

const DIFF_LABEL = { easy: "Easy", normal: "Normal", hard: "Hard" };
const LANG_LABEL = { en: "EN", tl: "TL" };

// localStorage wrapper that never throws (private mode, blocked storage).
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
};

const bestKey = mode => mode === "classic" ? "wordfall-best" : "wordfall-best-" + mode;
const getBest = mode => +store.get(bestKey(mode)) || 0;
