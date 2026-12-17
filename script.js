
// ======================================
// QPC MATCH MAKER - LIVE FIREBASE
// ======================================

// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAbiKadnL5PzOzXW5E0US8wk4y1JpiCrJw",
  authDomain: "qpc-2026.firebaseapp.com",
  databaseURL: "https://qpc-2026-default-rtdb.firebaseio.com",
  projectId: "qpc-2026",
  storageBucket: "qpc-2026.firebasestorage.app",
  messagingSenderId: "1025214687015",
  appId: "1:1025214687015:web:7f864514e5acb0f53d6b02",
  measurementId: "G-29V736P9T7"
};

firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.database();
const ref = db.ref("qpc");

let data = {
  players: {},
  teams: {},
  matches: {},
  history: {},
  session: null
};

let isAdmin = false;
let currentUser = null;

// ======================================
// NAVIGATION
// ======================================

function showPage(id, button) {
  document.querySelectorAll(".page").forEach(p =>
    p.classList.remove("active")
  );

  document.getElementById(id).classList.add("active");

  document.querySelectorAll("nav button").forEach(b =>
    b.classList.remove("active")
  );

  if (button) button.classList.add("active");

  renderAll();
}

// ======================================
// FIREBASE LIVE LISTENER
// ======================================

ref.on("value", snapshot => {
  data = snapshot.val() || {
    players: {},
    teams: {},
    matches: {},
    history: {},
    session: null
  };

  data.players ||= {};
  data.teams ||= {};
  data.matches ||= {};
  data.history ||= {};

  document.getElementById("connection").textContent =
    navigator.onLine ? "● LIVE DATA CONNECTED" : "● OFFLINE";

  renderAll();
}, error => {
  document.getElementById("connection").textContent =
    "Database error: " + error.message;
});

// ======================================
// AUTHENTICATION
// ======================================

auth.onAuthStateChanged(async user => {
  currentUser = user;
  isAdmin = false;

  if (user) {
    try {
      const snap = await db.ref("admins/" + user.uid).once("value");
      isAdmin = snap.val() === true;
    } catch (e) {
      console.error(e);
    }
  }

  updateAdminUI();
  renderAll();
});

async function adminLogin() {
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  if (!email || !password) {
    return alert("Enter your email and password.");
  }

  try {
    const result = await auth.signInWithEmailAndPassword(
      email, password
    );

    const adminSnap = await db.ref("admins/" + result.user.uid)
      .once("value");

    if (adminSnap.val() !== true) {
      await auth.signOut();
      document.getElementById("loginMessage").textContent =
        "This account is not an authorized admin.";
      return;
    }

    alert("Admin login successful!");
    updateAdminUI();

  } catch (error) {
    document.getElementById("loginMessage").textContent =
      error.message;
  }
}

async function adminLogout() {
  await auth.signOut();
  isAdmin = false;
  updateAdminUI();
}

function updateAdminUI() {
  document.getElementById("loginBox")
    .classList.toggle("hidden", isAdmin);

  document.getElementById("adminBox")
    .classList.toggle("hidden", !isAdmin);

  document.getElementById("adminAddPlayer")
    .classList.toggle("hidden", !isAdmin);
}

function requireAdmin() {
  if (!isAdmin || !currentUser) {
    alert("Admin access required.");
    return false;
  }
  return true;
}

// ======================================
// HELPERS
// ======================================

function playersArray() {
  return Object.entries(data.players).map(([id, p]) => ({
    id, ...p
  }));
}

function matchesArray() {
  return Object.entries(data.matches).map(([id, m]) => ({
    id, ...m
  })).sort((a, b) =>
    a.round - b.round || a.court - b.court
  );
}

function playerName(id) {
  return data.players[id]?.name || "Unknown";
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

function shuffle(array) {
  const a = [...array];

  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }

  return a;
}

// ======================================
// PLAYER MANAGEMENT
// ======================================

async function addPlayer() {
  if (!requireAdmin()) return;

  const name = document.getElementById("newPlayer")
    .value.trim();

  if (!name) return alert("Enter player name.");

  const duplicate = playersArray().some(p =>
    p.name.toLowerCase() === name.toLowerCase()
  );

  if (duplicate) return alert("Player already exists.");

  const playerRef = ref.child("players").push();

  await playerRef.set({
    name,
    wins: 0,
    losses: 0,
    games: 0,
    rating: 50
  });

  document.getElementById("newPlayer").value = "";
}

async function deletePlayer(id) {
  if (!requireAdmin()) return;

  const pending = matchesArray().some(m =>
    !m.done && m.players.includes(id)
  );

  if (pending) {
    return alert("Player has a pending match. Reset the session first.");
  }

  if (!confirm("Delete this player?")) return;

  await ref.child("players/" + id).remove();

  for (const [teamId, team] of Object.entries(data.teams)) {
    if (team.players.includes(id)) {
      await ref.child("teams/" + teamId).remove();
    }
  }
}

// ======================================
// FIXED PAIRING
// ======================================

function toggleFixed() {
  const visible =
    document.getElementById("pairingType").value === "Fixed";

  document.getElementById("fixedArea")
    .classList.toggle("hidden", !visible);

  updatePlayerSelects();
}

function updatePlayerSelects() {
  ["fixed1", "fixed2"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;

    const old = el.value;

    el.innerHTML = '<option value="">Select Player</option>' +
      playersArray().map(p =>
        `<option value="${p.id}">${escapeHTML(p.name)}</option>`
      ).join("");

    el.value = old;
  });

  const list = document.getElementById("fixedList");
  if (!list) return;

  list.innerHTML = Object.entries(data.teams).map(([id, t]) => `
    <div class="record">
      <span>${escapeHTML(playerName(t.players[0]))} & ${escapeHTML(playerName(t.players[1]))}</span>
      ${isAdmin ? `<button class="danger" onclick="removeTeam('${id}')">Remove</button>` : ""}
    </div>
  `).join("");
}

async function addFixedTeam() {
  if (!requireAdmin()) return;

  const a = document.getElementById("fixed1").value;
  const b = document.getElementById("fixed2").value;

  if (!a || !b || a === b) {
    return alert("Select two different players.");
  }

  const used = Object.values(data.teams).some(t =>
    t.players.includes(a) || t.players.includes(b)
  );

  if (used) return alert("Player already belongs to a fixed team.");

  await ref.child("teams").push().set({
    players: [a, b]
  });
}

async function removeTeam(id) {
  if (!requireAdmin()) return;
  await ref.child("teams/" + id).remove();
}

// ======================================
// GENERATE MATCH QUEUE
// ======================================

async function generateMatches() {
  if (!requireAdmin()) return;

  if (matchesArray().some(m => !m.done)) {
    return alert("Finish or reset the existing match queue first.");
  }

  const mode = document.getElementById("gameType").value;
  const pairing = document.getElementById("pairingType").value;
  const courts = Math.max(1, Number(document.getElementById("courts").value) || 1);
  const rounds = Math.max(1, Number(document.getElementById("rounds").value) || 1);

  const generated = [];

  if (pairing === "Blind") {
    const pool = playersArray().map(p => p.id);

    if (pool.length < 4) {
      return alert("At least 4 players are required.");
    }

    for (let r = 1; r <= rounds; r++) {
      const shuffled = shuffle(pool);

      for (let i = 0; i + 3 < shuffled.length; i += 4) {
        generated.push({
          round: r,
          court: (Math.floor(i / 4) % courts) + 1,
          players: shuffled.slice(i, i + 4),
          done: false
        });
      }
    }

  } else {
    const teams = Object.values(data.teams);

    if (teams.length < 2) {
      return alert("At least 2 fixed teams are required.");
    }

    for (let r = 1; r <= rounds; r++) {
      const shuffled = shuffle(teams);

      for (let i = 0; i + 1 < shuffled.length; i += 2) {
        generated.push({
          round: r,
          court: (Math.floor(i / 2) % courts) + 1,
          players: [
            ...shuffled[i].players,
            ...shuffled[i + 1].players
          ],
          done: false
        });
      }
    }
  }

  if (!generated.length) {
    return alert("No matches generated.");
  }

  const updates = {};

  updates["matches"] = {};
  generated.forEach((m, i) => {
    updates["matches"][`match_${Date.now()}_${i}`] = m;
  });

  updates["session"] = {
    mode,
    pairing,
    courts,
    rounds,
    createdAt: new Date().toISOString()
  };

  await ref.update(updates);

  alert(generated.length + " matches generated!");

  showPage("matches",
    document.querySelectorAll("nav button")[3]);
}

// ======================================
// MATCH DISPLAY
// ======================================

function matchHTML(m, title) {
  if (!m) return "No match available.";

  return `
    <h3>${title}</h3>
    <p>Round ${m.round} · Court ${m.court}</p>
    <div class="team">
      ${escapeHTML(playerName(m.players[0]))}
      & ${escapeHTML(playerName(m.players[1]))}
    </div>
    <div class="vs">VS</div>
    <div class="team">
      ${escapeHTML(playerName(m.players[2]))}
      & ${escapeHTML(playerName(m.players[3]))}
    </div>
  `;
}

function renderMatches() {
  const all = matchesArray();
  const pending = all.filter(m => !m.done);
  const current = pending[0];
  const next = pending[1];

  document.getElementById("currentMatch").innerHTML =
    current ? matchHTML(current, "") :
    "<h3>🏆 All matches completed!</h3>";

  document.getElementById("nextMatch").innerHTML =
    next ? matchHTML(next, "UP NEXT") :
    "No next match available.";

  document.getElementById("scoreArea").innerHTML =
    current && isAdmin ? `
      <h3>Enter Score</h3>
      <div class="score">
        <input id="score1" type="number" min="0" placeholder="Team 1">
        <input id="score2" type="number" min="0" placeholder="Team 2">
      </div>
      <button class="primary" onclick="saveScore('${current.id}')">
        SAVE RESULT & NEXT MATCH
      </button>
    ` : current ?
      "<p>Admin will save the result.</p>" : "";

  document.getElementById("upcoming").innerHTML =
    pending.slice(2).map(m => `
      <div class="card">
        <b>Round ${m.round} · Court ${m.court}</b>
        <p>${escapeHTML(playerName(m.players[0]))} & ${escapeHTML(playerName(m.players[1]))}</p>
        <div class="vs">VS</div>
        <p>${escapeHTML(playerName(m.players[2]))} & ${escapeHTML(playerName(m.players[3]))}</p>
      </div>
    `).join("") || "<p>No other upcoming matches.</p>";
}

// ======================================
// SAVE SCORE & UPDATE RATINGS
// ======================================

async function saveScore(id) {
  if (!requireAdmin()) return;

  const s1 = document.getElementById("score1").value;
  const s2 = document.getElementById("score2").value;

  if (s1 === "" || s2 === "") {
    return alert("Enter both scores.");
  }

  const a = Number(s1);
  const b = Number(s2);

  if (!Number.isInteger(a) || !Number.isInteger(b) ||
      a < 0 || b < 0 || a === b) {
    return alert("Enter valid scores. Ties are not allowed.");
  }

  const match = data.matches[id];

  if (!match || match.done) return alert("Match is unavailable.");

  // Only the first pending match may be completed.
  const first = matchesArray().find(m => !m.done);

  if (!first || first.id !== id) {
    return alert("Please complete matches in queue order.");
  }

  const team1Won = a > b;
  const winners = team1Won ?
    match.players.slice(0, 2) : match.players.slice(2, 4);

  const losers = team1Won ?
    match.players.slice(2, 4) : match.players.slice(0, 2);

  const updates = {};

  updates[`matches/${id}/done`] = true;
  updates[`matches/${id}/score1`] = a;
  updates[`matches/${id}/score2`] = b;
  updates[`matches/${id}/winner`] = team1Won ? 1 : 2;
  updates[`matches/${id}/completedAt`] = new Date().toISOString();

  [...winners, ...losers].forEach(playerId => {
    const p = data.players[playerId];
    if (!p) return;

    const won = winners.includes(playerId);

    updates[`players/${playerId}/games`] = (p.games || 0) + 1;
    updates[`players/${playerId}/wins`] =
      (p.wins || 0) + (won ? 1 : 0);
    updates[`players/${playerId}/losses`] =
      (p.losses || 0) + (won ? 0 : 1);

    updates[`players/${playerId}/rating`] = Math.max(
      0,
      Math.min(100, (p.rating ?? 50) + (won ? 2 : -1))
    );
  });

  const historyRef = ref.child("history").push();

  updates[`history/${historyRef.key}`] = {
    ...match,
    score1: a,
    score2: b,
    winner: team1Won ? 1 : 2,
    done: true,
    date: new Date().toISOString()
  };

  // One atomic update for match and player records.
  await ref.update(updates);

  alert("Score saved! Next match is now Current Match.");
}

// ======================================
// RENDER PLAYERS & RECORDS
// ======================================

function renderPlayers() {
  document.getElementById("playerList").innerHTML =
    playersArray().map(p => `
      <div class="player-card">
        <div>
          <b>${escapeHTML(p.name)}</b>
          <p><small>${p.games || 0} Games · ${p.wins || 0} Wins · ${p.losses || 0} Losses</small></p>
          <div class="bar"><span style="width:${Math.max(0,Math.min(100,p.rating ?? 50))}%"></span></div>
          <small>Rating: ${(p.rating ?? 50).toFixed(1)}%</small>
        </div>
        ${isAdmin ? `<button class="danger" onclick="deletePlayer('${p.id}')">Delete</button>` : ""}
      </div>
    `).join("") || "<p>No players registered.</p>";
}

function renderRecords() {
  const sorted = playersArray().sort((a,b) =>
    (b.rating ?? 50) - (a.rating ?? 50)
  );

  document.getElementById("ratingList").innerHTML =
    sorted.map((p,i) => `
      <div class="player-card">
        <div>
          <b>#${i+1} ${escapeHTML(p.name)}</b>
          <div class="bar"><span style="width:${p.rating ?? 50}%"></span></div>
          <small>W: ${p.wins || 0} · L: ${p.losses || 0} · Games: ${p.games || 0}</small>
        </div>
        <b>${(p.rating ?? 50).toFixed(1)}%</b>
      </div>
    `).join("") || "<p>No player records.</p>";

  const history = Object.values(data.history).reverse();

  document.getElementById("history").innerHTML =
    history.map(m => `
      <div class="card">
        <b>Round ${m.round} · Court ${m.court}</b>
        <div class="team">
          ${escapeHTML(playerName(m.players[0]))} & ${escapeHTML(playerName(m.players[1]))}
        </div>
        <div class="vs">${m.score1} - ${m.score2}</div>
        <div class="team">
          ${escapeHTML(playerName(m.players[2]))} & ${escapeHTML(playerName(m.players[3]))}
        </div>
        <small>${escapeHTML(m.date || "")}</small>
      </div>
    `).join("") || "<p>No history yet.</p>";
}

// ======================================
// DASHBOARD
// ======================================

function renderDashboard() {
  const matches = matchesArray();
  const pending = matches.filter(m => !m.done);
  const completed = matches.filter(m => m.done);

  document.getElementById("playersCount").textContent =
    playersArray().length;

  document.getElementById("matchesCount").textContent =
    matches.length;

  document.getElementById("completedCount").textContent =
    completed.length;

  document.getElementById("pendingCount").textContent =
    pending.length;

  document.getElementById("dashboardCurrent").innerHTML =
    pending[0] ? matchHTML(pending[0], "") : "No active match.";

  document.getElementById("dashboardNext").innerHTML =
    pending[1] ? matchHTML(pending[1], "") : "No next match.";

  document.getElementById("topPlayers").innerHTML =
    playersArray().sort((a,b) =>
      (b.rating ?? 50) - (a.rating ?? 50)
    ).slice(0,5).map((p,i) => `
      <div class="record">
        <b>${i+1}. ${escapeHTML(p.name)}</b>
        <b>${(p.rating ?? 50).toFixed(1)}%</b>
      </div>
    `).join("") || "<p>No players yet.</p>";
}

// ======================================
// SESSION RESET
// ======================================

async function resetSession() {
  if (!requireAdmin()) return;

  if (!confirm("Reset all matches, teams and session? Player records will remain.")) return;

  await ref.update({
    matches: null,
    teams: null,
    session: null
  });

  alert("Session reset successfully.");
}

// ======================================
// RENDER EVERYTHING
// ======================================

function renderAll() {
  updateAdminUI();
  renderDashboard();
  renderPlayers();
  renderMatches();
  renderRecords();
  updatePlayerSelects();
}

window.addEventListener("online", () => {
  document.getElementById("connection").textContent =
    "● LIVE DATA CONNECTED";
});

window.addEventListener("offline", () => {
  document.getElementById("connection").textContent =
    "● OFFLINE";
});
