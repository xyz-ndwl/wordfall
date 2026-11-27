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

function row(i, cls, nameText, tagText, r) {
  const li = document.createElement("li");
  li.className = "row" + cls + (i === 0 ? " top" : "");
  const rk = document.createElement("span"); rk.className = "rk"; rk.textContent = i + 1;
  const nm = document.createElement("span"); nm.className = "nm"; nm.textContent = nameText;
  const tag = document.createElement("small"); tag.textContent = tagText; nm.appendChild(tag);
  const sc = document.createElement("span"); sc.className = "sc"; sc.textContent = (r.score || 0).toLocaleString();
  const w = document.createElement("span"); w.className = "mt"; w.textContent = r.wpm || 0;
  const a = document.createElement("span"); a.className = "mt"; a.textContent = (r.acc || 0) + "%";
  li.append(rk, nm, sc, w, a);
  return li;
}
function header(label) {
  const h = document.createElement("li"); h.className = "row headrow";
  h.innerHTML = `<span>#</span><span>${label}</span><span class="sc">Score</span><span class="mt">WPM</span><span class="mt">Acc</span>`;
  return h;
}
const tagFor = r => `${(MODES[r.mode] || MODES.classic).label} · ${DIFF_LABEL[r.diff] || ""} · ${LANG_LABEL[r.lang] || ""} · Lv ${r.level || 1}`;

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
  boardList.innerHTML = "";
  if (view === "all") {
    if (globalState === "off") { boardStatus.textContent = "The global leaderboard isn't connected yet. Your scores are in the You tab."; boardList.innerHTML = `<li class="empty">Connect Firebase to share scores with everyone who plays.</li>`; return; }
    if (globalState === "error") { boardStatus.textContent = "Couldn't reach the leaderboard. Check your connection and refresh."; return; }
    if (globalState === "loading") { boardStatus.textContent = "Loading scores…"; return; }
    boardStatus.textContent = "Live · top 10 players · Classic mode";
    if (!globalRows.length) { boardList.innerHTML = `<li class="empty">No scores yet. Play a round and take the top spot.</li>`; return; }
    boardList.appendChild(header("Player"));
    const me = getPlayerName().toLowerCase();
    globalRows.forEach((r, i) => boardList.appendChild(row(i, String(r.name).toLowerCase() === me ? " me" : "", r.name, tagFor(r), r)));
  } else {
    const runs = loadRuns();
    boardStatus.textContent = runs.length ? "Your 10 best games on this device" : "Saved on this device";
    if (!runs.length) { boardList.innerHTML = `<li class="empty">No games yet. Your 10 best runs will show up here.</li>`; return; }
    boardList.appendChild(header("Game"));
    runs.forEach((r, i) => {
      const d = new Date(r.at).toLocaleDateString(undefined, { month: "short", day: "numeric" });
      boardList.appendChild(row(i, r.at === lastPostedAt ? " me" : "", (r.name ? r.name + " · " : "") + d, tagFor(r), r));
    });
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
