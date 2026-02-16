/* App state and DOM refs (accessibility, auth, admin, sound) */
const choices = ["rock", "paper", "scissors"];
const playerDisplay = document.getElementById("playerDisplay");
const computerDisplay = document.getElementById("computerDisplay");
const resultDisplay = document.getElementById("resultDisplay");
const playerScoreDisplay = document.getElementById("playerScoreDisplay");
const computerScoreDisplay = document.getElementById("computerScoreDisplay");
const matchStatus = document.getElementById("matchStatus");
const streakDisplay = document.getElementById("streakDisplay");
const resetBtn = document.getElementById("resetBtn");
const helpModal = document.getElementById("helpModal");
const authModal = document.getElementById("authModal");
const adminModal = document.getElementById("adminModal");
const usernameInput = document.getElementById("usernameInput");
const passwordInput = document.getElementById("passwordInput");
const authMessage = document.getElementById("authMessage");
const userList = document.getElementById("userList");
const matchList = document.getElementById("matchList");
const currentUserBadge = document.getElementById("currentUser");
const adminBtn = document.getElementById("adminBtn");
const logoutBtn = document.getElementById("logoutBtn");
const soundToggle = document.getElementById("soundToggle");
const totalWinsDisplay = document.getElementById("totalWinsDisplay");

let playerScore = 0;
let computerScore = 0;
let winStreak = 0;
let isGameOver = false;

// --- simple client-side auth & persistence (demo) ---
let users = JSON.parse(localStorage.getItem('rps_users') || '[]');
let matches = JSON.parse(localStorage.getItem('rps_matches') || '[]');
let currentUser = JSON.parse(localStorage.getItem('rps_currentUser') || 'null');
let soundEnabled = localStorage.getItem('rps_sound') === 'true';

// username validation: allow letters, numbers and common symbols (no spaces or emoji)
const allowedUsernameRe = /^[A-Za-z0-9!@#\$%\^&\*\(\)\-_=+\[\]\{\};:'",.<>\/\\\?|`~]+$/;
usernameInput.addEventListener('input', () => {
  // remove emoji ranges and whitespace while typing
  const original = usernameInput.value;
  const cleaned = original.replace(/[\u{1F300}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '').replace(/\s+/g, '');
  if (cleaned !== original) {
    usernameInput.value = cleaned;
    authMessage.textContent = 'Usernames may not contain emoji or spaces';
  } else {
    authMessage.textContent = '';
  }
});

// ensure a demo admin exists
if (!users.find(u => u.username === 'admin')) {
  users.push({ username: 'admin', password: 'admin', role: 'admin', banned: false });
  localStorage.setItem('rps_users', JSON.stringify(users));
}

// Persistent Stats
let totalArenaWins = parseInt(localStorage.getItem("totalArenaWins") || "0", 10);
totalWinsDisplay.textContent = `Total Arena Wins: ${totalArenaWins}`;

// --- UI helpers ---
function openHelp() { helpModal.style.display = "flex"; trapFocus(helpModal); }
function closeHelp() { helpModal.style.display = "none"; releaseFocus(); }

function openAuth() { authModal.style.display = 'flex'; usernameInput.focus(); trapFocus(authModal); }
function closeAuth() { authModal.style.display = 'none'; authMessage.textContent = ''; releaseFocus(); }

function openAdmin() { adminModal.style.display = 'flex'; renderAdminPanel(); trapFocus(adminModal); }
function closeAdmin() { adminModal.style.display = 'none'; releaseFocus(); }

function setCurrentUser(user) {
  currentUser = user;
  localStorage.setItem('rps_currentUser', JSON.stringify(user));
  renderUserUI();
}
function logoutUser() { currentUser = null; localStorage.removeItem('rps_currentUser'); renderUserUI(); }

function renderUserUI() {
  currentUserBadge.textContent = currentUser ? currentUser.username : 'Guest';
  adminBtn.style.display = (currentUser && currentUser.role === 'admin') ? 'inline-block' : 'none';
  logoutBtn.style.display = currentUser ? 'inline-block' : 'none';
  soundToggle.setAttribute('aria-pressed', String(!!soundEnabled));
}

// sign up / sign in (client-only demo)
document.getElementById('signUpBtn').addEventListener('click', () => {
  const username = usernameInput.value.trim();
  const password = passwordInput.value;
  if (!username || !password) { authMessage.textContent = 'Enter username & password'; return; }
  if (!allowedUsernameRe.test(username)) { authMessage.textContent = 'Username may only contain letters, numbers and symbols (no spaces or emoji)'; return; }
  if (users.find(u => u.username === username)) { authMessage.textContent = 'Username taken'; return; }
  const user = { username, password, role: 'player', banned: false, bestStreak: 0 };
  users.push(user);
  localStorage.setItem('rps_users', JSON.stringify(users));
  // attempt remote save when configured
  if (remoteEnabled) saveUserRemote(user).catch(() => {});
  setCurrentUser(user);
  // clear inputs after successful sign-up
  usernameInput.value = '';
  passwordInput.value = '';
  authMessage.textContent = 'Account created and signed in';
  setTimeout(closeAuth, 700);
});

document.getElementById('signInBtn').addEventListener('click', () => {
  const username = usernameInput.value.trim();
  const password = passwordInput.value;
  if (!username || !password) { authMessage.textContent = 'Enter username & password'; return; }
  const user = users.find(u => u.username === username && u.password === password);
  if (!user) { authMessage.textContent = 'Invalid credentials'; return; }
  if (user.banned) { authMessage.textContent = 'This account is banned'; return; }
  setCurrentUser(user);
  // attempt to ensure remote user exists when configured
  if (remoteEnabled) saveUserRemote(user).catch(() => {});
  // clear inputs after successful sign-in
  usernameInput.value = '';
  passwordInput.value = '';
  authMessage.textContent = 'Signed in';
  setTimeout(closeAuth, 400);
});

function saveMatchRecord(record) {
  matches.push(record);
  localStorage.setItem('rps_matches', JSON.stringify(matches));
  if (remoteEnabled && remoteDB) {
    // use centralized save with error handling
    saveMatchRemote(record).catch(err => console.warn('remote match save failed', err));
  }
}

function playSfx(type) {
  if (!soundEnabled) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type === 'win' ? 'sine' : 'square';
    o.frequency.value = type === 'win' ? 880 : 220;
    o.connect(g); g.connect(ctx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.15);
    setTimeout(() => { o.stop(); ctx.close(); }, 180);
  } catch (e) { /* ignore on unsupported browsers */ }
}

function confettiBurst() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const container = document.createElement('div');
  container.className = 'confetti-container';
  document.body.appendChild(container);
  const colors = ['#ff6b6b','#ffd166','#06d6a0','#4d96ff','#c77dff'];
  for (let i=0;i<24;i++) {
    const p = document.createElement('div');
    p.className = 'confetti-piece';
    p.style.background = colors[i % colors.length];
    p.style.left = Math.random() * 100 + '%';
    p.style.transform = `rotate(${Math.random()*360}deg)`;
    container.appendChild(p);
  }
  setTimeout(() => container.remove(), 1400);
}

function playGame(playerChoice) {
  if (isGameOver) return;
  if (currentUser && currentUser.banned) { resultDisplay.textContent = 'ACCOUNT BANNED'; return; }

  resultDisplay.textContent = 'THINKING...';
  resultDisplay.classList.remove('greenText','redText');
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) resultDisplay.classList.add('shaking');
  toggleButtons(true);

  setTimeout(() => {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) resultDisplay.classList.remove('shaking');
    const computerChoice = choices[Math.floor(Math.random() * choices.length)];
    let result;

    if (playerChoice === computerChoice) { result = "IT'S A TIE!"; winStreak = 0; }
    else {
      switch (playerChoice) {
        case 'rock': result = (computerChoice === 'scissors') ? 'YOU WIN!' : 'YOU LOSE!'; break;
        case 'paper': result = (computerChoice === 'rock') ? 'YOU WIN!' : 'YOU LOSE!'; break;
        case 'scissors': result = (computerChoice === 'paper') ? 'YOU WIN!' : 'YOU LOSE!'; break;
      }
    }

    playerDisplay.textContent = `PLAYER: ${playerChoice.toUpperCase()}`;
    computerDisplay.textContent = `COMPUTER: ${computerChoice.toUpperCase()}`;
    resultDisplay.textContent = result;

    if (result === 'YOU WIN!') {
      resultDisplay.classList.add('greenText'); playerScore++; winStreak++; playerScoreDisplay.textContent = playerScore; playSfx('win'); confettiBurst();
    } else if (result === 'YOU LOSE!') {
      resultDisplay.classList.add('redText'); computerScore++; winStreak = 0; computerScoreDisplay.textContent = computerScore; playSfx('lose');
    } else { winStreak = 0; }

    // save match record (guest or signed-in)
    saveMatchRecord({ username: currentUser ? currentUser.username : 'guest', timestamp: Date.now(), playerChoice, computerChoice, result });

    updateStreakUI();
    checkIntensity();
    checkMatchWinner();
    if (!isGameOver) toggleButtons(false);
  }, 600);
}

function checkIntensity() {
  if (playerScore === 4 || computerScore === 4) {
    document.body.classList.add('match-point-active');
    matchStatus.textContent = '🔥 MATCH POINT 🔥';
  } else {
    document.body.classList.remove('match-point-active');
    if (!playerScore && !computerScore) matchStatus.textContent = '';
  }
}

function checkMatchWinner() {
  if (playerScore === 5 || computerScore === 5) {
    isGameOver = true;
    if (playerScore === 5) {
      matchStatus.textContent = '🏆 CHAMPION!';
      totalArenaWins++;
      localStorage.setItem('totalArenaWins', totalArenaWins);
      totalWinsDisplay.textContent = `Total Arena Wins: ${totalArenaWins}`;
      // update user's best streak if signed in
      if (currentUser) {
        const u = users.find(x => x.username === currentUser.username);
        if (u) { u.bestStreak = Math.max(u.bestStreak || 0, winStreak); localStorage.setItem('rps_users', JSON.stringify(users)); }
      }
    } else {
      matchStatus.textContent = '💀 DEFEATED!';
    }
    resetBtn.style.display = 'block';
    toggleButtons(true);
  }
}

function updateStreakUI() { streakDisplay.textContent = winStreak >= 2 ? `🔥 ${winStreak} WIN STREAK` : ''; }
function toggleButtons(disabled) { document.querySelectorAll('.choice-btn').forEach(btn => { btn.disabled = disabled; btn.setAttribute('aria-disabled', String(disabled)); }); }

function resetGame() {
  playerScore = 0; computerScore = 0; winStreak = 0; isGameOver = false;
  playerScoreDisplay.textContent = 0; computerScoreDisplay.textContent = 0;
  resultDisplay.textContent = ''; matchStatus.textContent = ''; streakDisplay.textContent = '';
  playerDisplay.textContent = 'PLAYER: —'; computerDisplay.textContent = 'COMPUTER: —';
  document.body.classList.remove('match-point-active');
  resetBtn.style.display = 'none'; toggleButtons(false);
}

// --- admin panel & utils ---
let adminFilterUser = null;

function renderAdminPanel() {
  userList.innerHTML = '';
  users.forEach(u => {
    const div = document.createElement('div');
    div.className = 'admin-user';

    const isSelected = adminFilterUser === u.username;

    // left side: clickable username + role/banned indicators
    const left = document.createElement('div');
    left.style.display = 'flex';
    left.style.gap = '8px';
    left.style.alignItems = 'center';

    const nameBtn = document.createElement('button');
    nameBtn.className = 'admin-username' + (isSelected ? ' selected' : '');
    nameBtn.textContent = u.username;
    nameBtn.addEventListener('click', () => showUserMatches(u.username));

    const roleSpan = document.createElement('span');
    roleSpan.className = 'user-role';
    roleSpan.textContent = u.role === 'admin' ? '(admin)' : '';

    const bannedSpan = document.createElement('span');
    bannedSpan.className = 'banned';
    bannedSpan.textContent = u.banned ? '[BANNED]' : '';

    left.appendChild(nameBtn);
    if (roleSpan.textContent) left.appendChild(roleSpan);
    if (bannedSpan.textContent) left.appendChild(bannedSpan);

    // right side: actions
    const right = document.createElement('div');
    const banBtn = document.createElement('button');
    banBtn.textContent = u.banned ? 'Unban' : 'Ban';
    banBtn.addEventListener('click', () => { toggleBan(u.username); });
    right.appendChild(banBtn);

    div.appendChild(left);
    div.appendChild(right);
    userList.appendChild(div);
  });

  renderMatches(adminFilterUser);
}

function renderMatches(filterUsername = null) {
  matchList.innerHTML = '';

  const header = document.createElement('div');
  header.className = 'match-header';
  header.innerHTML = `<strong>${filterUsername ? 'Matches for ' + filterUsername : 'Recent matches (all users)'}</strong>`;

  if (filterUsername) {
    const clearBtn = document.createElement('button');
    clearBtn.className = 'clear-filter';
    clearBtn.textContent = 'Show all';
    clearBtn.addEventListener('click', clearAdminFilter);
    header.appendChild(clearBtn);
  }

  matchList.appendChild(header);

  const filtered = filterUsername ? matches.filter(m => m.username === filterUsername) : matches;
  const list = (filtered || []).slice().reverse().slice(0, 200);
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-match';
    empty.textContent = filterUsername ? 'No matches for this user' : 'No matches yet';
    matchList.appendChild(empty);
    return;
  }

  list.forEach(m => {
    const el = document.createElement('div');
    el.className = 'match-row';
    el.textContent = `${new Date(m.timestamp).toLocaleString()} • ${m.username} • ${m.playerChoice} vs ${m.computerChoice} → ${m.result}`;
    matchList.appendChild(el);
  });
}

function showUserMatches(username) {
  adminFilterUser = username;
  renderAdminPanel();
  matchList.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function clearAdminFilter() {
  adminFilterUser = null;
  renderAdminPanel();
}

function toggleBan(username) {
  const u = users.find(x => x.username === username);
  if (!u) return;
  u.banned = !u.banned;
  localStorage.setItem('rps_users', JSON.stringify(users));
  // try to update remote copy when available
  if (remoteEnabled && remoteDB) {
    saveUserRemote(u).catch(e => console.warn('remote user update failed', e));
  }
  renderAdminPanel();
  if (currentUser && currentUser.username === username) renderUserUI();
}

// focus-trap for modals (accessibility)
let lastFocused = null;
function trapFocus(modal) {
  lastFocused = document.activeElement;
  const focusable = modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
  if (focusable.length) focusable[0].focus();
  document.addEventListener('focus', _focusHandler, true);
}
function _focusHandler(e) {
  const modal = document.querySelector('.modal[style*="display: flex"]');
  if (modal && !modal.contains(e.target)) {
    e.stopPropagation();
    modal.querySelector('button, input, [tabindex]:not([tabindex="-1"])').focus();
  }
}
function releaseFocus() { document.removeEventListener('focus', _focusHandler, true); if (lastFocused) lastFocused.focus(); }

// keyboard shortcuts (when no modal/input is focused)
document.addEventListener('keydown', e => {
  const modalOpen = document.querySelector('.modal[style*="display: flex"]');
  const activeIsInput = document.activeElement && (['INPUT','TEXTAREA'].includes(document.activeElement.tagName));
  if (modalOpen || activeIsInput) {
    if (e.key === 'Escape') { closeHelp(); closeAuth(); closeAdmin(); }
    return;
  }

  const k = e.key.toLowerCase();
  if (k === 'r' || k === '1') document.querySelector('[data-choice="rock"]').click();
  if (k === 'p' || k === '2') document.querySelector('[data-choice="paper"]').click();
  if (k === 's' || k === '3') document.querySelector('[data-choice="scissors"]').click();
});

// sound toggle
soundToggle.addEventListener('click', () => { soundEnabled = !soundEnabled; localStorage.setItem('rps_sound', soundEnabled); soundToggle.setAttribute('aria-pressed', String(soundEnabled)); });

// Initialize UI
renderUserUI();
toggleButtons(false);

// --- optional Firebase remote sync ---
// If you want cross-device accounts, add your Firebase config in `firebase-config.js` (see template).
let remoteEnabled = false;
let remoteDB = null;

function disableRemoteSync(reason) {
  // turn off remote usage so we stop repeatedly logging permission errors
  remoteEnabled = false;
  remoteDB = null;
  console.warn('RPS: remote sync disabled —', reason || 'permission error');
  try {
    if (typeof totalWinsDisplay !== 'undefined' && totalWinsDisplay) {
      totalWinsDisplay.textContent = `Total Arena Wins: ${totalArenaWins} (remote disabled)`;
    }
  } catch (e) { /* ignore UI update failure */ }
}

function loadScript(url) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = url; s.onload = resolve; s.onerror = reject; document.head.appendChild(s);
  });
}

async function initRemoteSync() {
  try {
    if (!window.RPS_FIREBASE_CONFIG) return; // nothing configured — use localStorage only

    // Guard: avoid initializing with the bundled public/demo project (it typically has restrictive rules)
    if (window.RPS_FIREBASE_CONFIG && window.RPS_FIREBASE_CONFIG.projectId === 'rock-paper-scissors-game-10d14') {
      console.warn('RPS: demo Firebase config detected — remote sync disabled by default');
      disableRemoteSync('demo firebase config');
      return;
    }

    await loadScript('https://www.gstatic.com/firebasejs/9.22.1/firebase-app-compat.js');
    await loadScript('https://www.gstatic.com/firebasejs/9.22.1/firebase-firestore-compat.js');
    firebase.initializeApp(window.RPS_FIREBASE_CONFIG);
    remoteDB = firebase.firestore();
    remoteEnabled = true;
    await syncFromRemote();
    if (remoteEnabled && remoteDB) {
      console.info('RPS: Firebase sync enabled');
    } else {
      console.warn('RPS: Firebase sync disabled after initial sync (check Firestore rules or credentials)');
    }
  } catch (err) {
    console.warn('RPS: remote sync init failed', err);
    remoteEnabled = false;
  }
}

async function syncFromRemote() {
  if (!remoteEnabled || !remoteDB) return;
  try {
    const uSnap = await remoteDB.collection('users').get();
    const remoteUsers = uSnap.docs.map(d => d.data());
    // merge users (remote overrides local where collisions occur)
    const mergedUsers = {};
    users.forEach(u => mergedUsers[u.username] = u);
    remoteUsers.forEach(ru => mergedUsers[ru.username] = ru);
    users = Object.values(mergedUsers);
    localStorage.setItem('rps_users', JSON.stringify(users));

    const mSnap = await remoteDB.collection('matches').get();
    const remoteMatches = mSnap.docs.map(d => d.data());
    // merge matches and dedupe by composite key
    const key = r => `${r.timestamp}-${r.username}-${r.playerChoice}-${r.computerChoice}`;
    const seen = new Map();
    matches.concat(remoteMatches).forEach(r => { seen.set(key(r), r); });
    matches = Array.from(seen.values());
    localStorage.setItem('rps_matches', JSON.stringify(matches));

    renderAdminPanel();
  } catch (e) {
    console.warn('syncFromRemote failed', e);
    if (e && (e.code === 'permission-denied' || /insufficient permissions|Missing or insufficient permissions/i.test(e.message || ''))) {
      disableRemoteSync('Firestore permission denied');
    }
  }
}

function saveUserRemote(user) {
  if (!remoteEnabled || !remoteDB) return Promise.resolve();
  return remoteDB.collection('users').doc(user.username).set(user).catch(e => {
    if (e && (e.code === 'permission-denied' || /insufficient permissions|Missing or insufficient permissions/i.test(e.message || ''))) {
      disableRemoteSync('Firestore permission denied during saveUserRemote');
    }
    return Promise.reject(e);
  });
}

function saveMatchRemote(record) {
  if (!remoteEnabled || !remoteDB) return Promise.resolve();
  return remoteDB.collection('matches').add(record).catch(e => {
    if (e && (e.code === 'permission-denied' || /insufficient permissions|Missing or insufficient permissions/i.test(e.message || ''))) {
      disableRemoteSync('Firestore permission denied during saveMatchRemote');
    }
    return Promise.reject(e);
  });
}

// start remote sync if configured
initRemoteSync().catch(() => {});
