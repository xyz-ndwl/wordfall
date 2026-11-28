// Leaderboard: "Everyone" (Firebase Firestore, Classic mode only) and "You" (this browser).
// Firebase settings live in js/firebase-config.js.
const { initLeaderboard, renderTop3, renderBoard, submitScore, loadRuns } = (() => {

const $ = id => document.getElementById(id);
const boardList = $("boardList"), boardStatus = $("boardStatus");
let view = "all", globalRows = null, globalState = "loading", fdb = null, lastPostedAt = null;
let getPlayerName = () => "";

function loadRuns() {
  try { const r = JSON.parse(store.get("wordfall-runs") || "[]"); return Array.isArray(r) ? r : []; } catch (e) { return []; }
}

function initFirebase() {
  const cfg = window.FIREBASE_CONFIG;
  if (!cfg || !cfg.apiKey || !cfg.projectId) { globalState = "off"; return renderBoard(); }
  if (!window.firebase) { globalState = "error"; return renderBoard(); }
  try {
    firebase.initializeApp(cfg);
    fdb = firebase.firestore();
    fdb.collection("scores").orderBy("score", "desc").limit(60).onSnapshot(snap => {
      // keep only each player's best score
      const seen = new Set(), rows = [];
      snap.forEach(doc => {
        const r = doc.data(), key = String(r.name || "").toLowerCase();
        if (!key || seen.has(key)) return;
        seen.add(key); rows.push({ ...r, id: doc.id });
      });
      globalRows = rows.slice(0, 10); globalState = "live"; renderBoard();
    }, () => { globalState = "error"; renderBoard(); });
  } catch (e) { globalState = "error"; renderBoard(); }
}

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// Colored initials avatar. The color comes from the name, so a player keeps the same color.
const AV_COLORS = [["#e63946", "#fff"], ["#2ec4b6", "#06302b"], ["#3a86ff", "#fff"], ["#ff7aa8", "#3a0d1c"], ["#8b5cf6", "#fff"], ["#f5b82e", "#2b1d00"], ["#10b981", "#032b1f"]];
function avatar(name, cls) {
  const n = String(name || "?").trim();
  const parts = n.split(/\s+/).filter(Boolean);
  const ini = (parts.length > 1 ? parts[0][0] + parts[1][0] : n.slice(0, 2)).toUpperCase();
  let h = 0; for (const ch of n.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, fg] = AV_COLORS[h % AV_COLORS.length];
  const a = el("span", "av" + (cls ? " " + cls : ""), ini);
  a.style.background = bg; a.style.color = fg;
  return a;
}
const day = r => r.at ? new Date(r.at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : null;
// "You" tab (local) also shows the mode and the date, since it mixes modes and days
const metaFor = (r, local) => [local ? (MODES[r.mode] || MODES.classic).label : null, DIFF_LABEL[r.diff], `${r.wpm || 0} WPM`, `${r.acc || 0}%`, local ? day(r) : null].filter(Boolean).join(" · ");

// Ranks 1–3 stand on a podium (2nd left, 1st middle, 3rd right).
function podium(rows, isMe, label) {
  const box = $("podium"); box.innerHTML = "";
  [1, 0, 2].forEach(i => {
    const r = rows[i]; if (!r) return;
    const col = el("div", `pod p${i + 1}` + (isMe(r) ? " me" : ""));
    col.append(avatar(r.name, "lg"), el("span", "pnm", label(r)), el("b", "psc", (r.score || 0).toLocaleString()));
    if (label.local) col.appendChild(el("small", "pday", day(r)));
    col.appendChild(el("div", "blk", i + 1));
    box.appendChild(col);
  });
}
// Ranks 4+ are player cards: rank, avatar, name with difficulty/WPM/accuracy, score.
function card(r, i, isMe, label, withMode) {
  const li = el("li", "lrow" + (isMe(r) ? " me" : ""));
  const who = el("span", "who"); who.append(el("span", "lnm", label(r)), el("small", "", metaFor(r, withMode)));
  li.append(el("span", "rk", i + 1), avatar(r.name), who, el("b", "lsc", (r.score || 0).toLocaleString()));
  return li;
}
// Top 8 (podium + 5 cards) so the board always fits the game frame without scrolling.
function fillBoard(rows, isMe, label, withMode) {
  rows = rows.slice(0, matchMedia("(max-width:640px)").matches ? 6 : 8); // phones: podium + 3 cards
  podium(rows, isMe, label);
  rows.slice(3).forEach((r, k) => boardList.appendChild(card(r, k + 3, isMe, label, withMode)));
}

// Top-5 strip under the game: Classic scores, global when connected, otherwise this device.
function renderTop3() {
  const ol = $("top3"); if (!ol) return;
  ol.innerHTML = "";
  const live = globalState === "live";
  $("stripTitle").textContent = live ? "Top players" : "Your best runs";
  const rows = (live ? globalRows : loadRuns().filter(r => (r.mode || "classic") === "classic")).slice(0, 5);
  if (!rows.length) {
    const li = document.createElement("li"); li.className = "empty-note";
    li.textContent = live ? "No scores yet. Take the top spot." : "No games yet. Play a Classic run to get on the board.";
    ol.appendChild(li); return;
  }
  rows.forEach((r, i) => {
    const li = document.createElement("li");
    const rk = document.createElement("span"); rk.className = "rk"; rk.textContent = i + 1;
    const nm = document.createElement("span"); nm.textContent = r.name || "You";
    const b = document.createElement("b"); b.textContent = (r.score || 0).toLocaleString();
    li.append(rk, nm, b); ol.appendChild(li);
  });
}

function renderBoard() {
  renderTop3();
  boardList.innerHTML = ""; $("podium").innerHTML = "";
  if (view === "all") {
    if (globalState === "off") { boardStatus.textContent = "The global leaderboard isn't connected yet. Your scores are in the You tab."; boardList.innerHTML = `<li class="empty">Connect Firebase to share scores with everyone who plays.</li>`; return; }
    if (globalState === "error") { boardStatus.textContent = "Couldn't reach the leaderboard. Check your connection and refresh."; return; }
    if (globalState === "loading") { boardStatus.textContent = "Loading scores…"; return; }
    boardStatus.textContent = "Live · top players · Classic mode";
    if (!globalRows.length) { boardList.innerHTML = `<li class="empty">No scores yet. Play a round and take the top spot.</li>`; return; }
    const me = getPlayerName().toLowerCase();
    fillBoard(globalRows, r => String(r.name).toLowerCase() === me, r => r.name, false);
  } else {
    const runs = loadRuns();
    boardStatus.textContent = runs.length ? "Your best games on this device, every mode" : "Saved on this device";
    if (!runs.length) { boardList.innerHTML = `<li class="empty">No games yet. Your 10 best runs will show up here.</li>`; return; }
    const label = r => r.name || "You"; label.local = true;
    fillBoard(runs, r => r.at === lastPostedAt, label, true);
  }
}

function submitScore(st) {
  const note = $("rankNote");
  note.hidden = true;
  if (st.score <= 0) return;
  // this browser (every mode)
  const entry = { ...st, at: Date.now() };
  const runs = loadRuns().concat(entry).sort((x, y) => y.score - x.score).slice(0, 10);
  store.set("wordfall-runs", JSON.stringify(runs));
  lastPostedAt = entry.at;
  // everyone (Classic only, so scores are comparable)
  if (fdb && st.mode === "classic") {
    note.textContent = "Saving to the leaderboard…"; note.hidden = false;
    fdb.collection("scores").add({
      name: st.name, score: Math.round(st.score), wpm: Math.round(st.wpm), acc: Math.round(st.acc),
      level: Math.round(st.level), lang: st.lang, diff: st.diff, mode: "classic", at: firebase.firestore.FieldValue.serverTimestamp()
    }).then(() => {
      const better = (globalRows || []).filter(r => String(r.name).toLowerCase() !== st.name.toLowerCase() && r.score > st.score).length;
      note.textContent = better < 10 ? `Saved to the leaderboard · rank #${better + 1}` : "Saved to the leaderboard";
    }).catch(() => { note.textContent = "Couldn't post to the leaderboard. Your score is saved on this device."; });
  } else {
    const rank = runs.indexOf(entry);
    if (rank >= 0) { note.textContent = `#${rank + 1} in your top scores`; note.hidden = false; }
  }
  renderBoard();
}

function initLeaderboard(nameGetter) {
  getPlayerName = nameGetter;
  $("boardTabs").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    view = b.dataset.v;
    $("boardTabs").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b));
    renderBoard();
  });
  initFirebase();
}

return { initLeaderboard, renderTop3, renderBoard, submitScore, loadRuns };
})();
