import { initClientScene } from './client-scene.js';

const params = new URLSearchParams(location.search);
const gameId = params.get('id') || '189707';
const studioPreview = params.get('studioPreview') === '1';
let studioProject = null;
if (studioPreview) {
  try { studioProject = JSON.parse(localStorage.getItem(`rbx-studio-${gameId}`) || 'null'); } catch {}
}
const games = {
  '189707': ['Natural Disaster Survival', 'images/Thumbnails/games/wide_189707_0.png'],
  '192800': ['Work at a Pizza Place', 'images/Thumbnails/games/wide_192800_0.png'],
  '205224386': ['Hide and Seek Extreme', 'images/Thumbnails/games/wide_205224386_0.png'],
  '164051105': ['Theme Park Tycoon 2', 'images/Thumbnails/games/wide_164051105_0.png'],
  '155615604': ['Lumber Tycoon 2', 'images/Thumbnails/games/wide_155615604_0.png'],
  '142823291': ['Murder Mystery 2', 'images/Thumbnails/games/wide_142823291_0.png'],
  '69184822': ['Welcome to Bloxburg', 'images/Thumbnails/games/wide_69184822_0.png'],
  '292439477': ['MeepCity', 'images/Thumbnails/games/wide_292439477_0.png'],
  '277751860': ['Flee the Facility', 'images/Thumbnails/games/wide_277751860_0.png'],
  '258258996': ['Natural Disaster Survival', 'images/Thumbnails/games/wide_258258996_0.png'],
  '9689581': ['The Plaza', 'images/Thumbnails/games/wide_9689581_0.png'],
  '183364845': ['Speed Run 4', 'images/Thumbnails/games/wide_183364845_0.png'],
  default: ['Classic Roblox Place', 'images/Thumbnails/place_western.png']
};
let [gameName, gameThumb] = games[gameId] || games.default;
if (studioProject?.name) gameName = studioProject.name;
else if (gameId.startsWith('studio-')) {
  try {
    const response = await fetch('/api/games/published');
    const data = response.ok ? await response.json() : { games: [] };
    const created = (data.games || []).find(game => game.id === gameId);
    if (created) gameName = created.name;
  } catch {}
}
document.title = `${gameName} - ROBLOX Client`;
document.querySelector('#game-title').textContent = gameName;
if (studioPreview) {
  document.querySelector('#stop-test-client').hidden = false;
  document.querySelector('#stop-test-client').addEventListener('click', () => {
    location.href = `studio.html?id=${encodeURIComponent(gameId)}`;
  });
  document.querySelectorAll('[data-menu="studio"], [data-tab="studio"]').forEach(button => button.hidden = true);
  document.querySelector('#game-status').textContent = 'Studio play test';
}

const sessionToken = localStorage.getItem('rbx-app-session');

const canvas = document.querySelector('#world');
const keyState = new Set();
const remotePlayers = new Map();
let account = JSON.parse(localStorage.getItem('rbx-app-account') || 'null');
let avatarState = {};
try { avatarState = JSON.parse(localStorage.getItem('rbx_avatar_state') || '{}'); } catch {}
let worldX = 0;
let worldZ = 0;
let jumpUntil = 0;
let lastFrame = performance.now();
let lastNetworkMove = 0;
let room = null;
let isPaused = false;
let isRecording = false;
let toastTimeout;
let clientScene = null;
let moveDirection = { x: 0, z: 0 };
const stickVector = { x: 0, z: 0 };
const npcColors = ['#a73529', '#2875aa', '#7944a1', '#298b4d', '#bb792a'];

function showToast(text) {
  const toast = document.querySelector('#toast');
  toast.textContent = text;
  toast.classList.add('visible');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('visible'), 2300);
}

function addChatLine(name, text) {
  const row = document.createElement('div');
  row.className = 'chat-line';
  const strong = document.createElement('strong');
  strong.textContent = `${name}: `;
  row.append(strong, document.createTextNode(text));
  const log = document.querySelector('#chat-log');
  log.append(row);
  while (log.children.length > 6) log.firstElementChild.remove();
}

function playerRows() {
  const players = [{ id: 'self', username: account?.username || 'Player', color: '#298b4d' }];
  const multiplayer = [...remotePlayers.values()];
  return players.concat(multiplayer);
}

function renderPlayerList() {
  const list = playerRows();
  const html = list.map((player) => `<div class="player-row"><i class="player-dot" style="background:${player.color || '#54a4d7'}"></i>${escapeText(player.username)}</div>`).join('');
  const pauseList = document.querySelector('#pause-player-list');
  if (pauseList) pauseList.innerHTML = html;
}

function escapeText(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function openMenu(tab = 'people') {
  isPaused = true;
  document.querySelector('#pause-backdrop').hidden = false;
  document.querySelector('#menu-toggle').classList.add('active');
  document.querySelector('#menu-toggle').setAttribute('aria-pressed', 'true');
  setMenuTab(tab);
}

function openStudio() {
  location.href = 'studio.html';
}

function closeMenu() {
  isPaused = false;
  document.querySelector('#pause-backdrop').hidden = true;
  document.querySelector('#menu-toggle').classList.remove('active');
  document.querySelector('#menu-toggle').setAttribute('aria-pressed', 'false');
  canvas.focus?.();
}

function setChatOpen(open, focus = false) {
  document.body.classList.toggle('chat-active', open);
  const button = document.querySelector('#chat-toggle');
  button.classList.toggle('active', open);
  button.setAttribute('aria-pressed', String(open));
  if (open && focus) document.querySelector('#chat-input').focus();
}

function setMenuTab(tab) {
  if (tab === 'studio') { openStudio(); return; }
  document.querySelectorAll('[data-tab]').forEach((button) => button.classList.toggle('active', button.dataset.tab === tab));
  const title = tab.charAt(0).toUpperCase() + tab.slice(1);
  document.querySelector('#pause-title').textContent = title;
  const content = document.querySelector('#pause-content');
  if (tab === 'people') {
    content.innerHTML = `<h2 id="pause-title">People</h2><div class="pause-player-list">${playerRows().map((p) => `<div class="player-row"><i class="player-dot" style="background:${p.color || '#54a4d7'}"></i>${escapeText(p.username)}<span style="margin-left:auto;color:#c7d0d9">Connection</span></div>`).join('')}</div>`;
  } else if (tab === 'settings') {
    content.innerHTML = '<h2>Settings</h2><label class="setting-row">Volume <input type="range" min="0" max="100" value="70"></label><label class="setting-row">Graphics mode <select><option>Automatic</option><option>Manual</option></select></label><label class="setting-row">Camera mode <select><option>Classic</option><option>Follow</option></select></label><label class="setting-row">Movement <select><option>Keyboard + mouse</option><option>Click to move</option></select></label>';
  } else if (tab === 'report') {
    content.innerHTML = '<h2>Report</h2><p>Tell us about a problem in this game.</p><textarea class="report-input" maxlength="300" placeholder="What happened?"></textarea><button class="report-submit" type="button">Submit report</button>';
    content.querySelector('.report-submit').addEventListener('click', () => showToast('Report submitted. Thank you.'));
  } else if (tab === 'help') {
    content.innerHTML = '<h2>Help</h2><ul class="help-list"><li>W A S D or arrow keys — move</li><li>Space — jump</li><li>/ — chat</li><li>Escape — open or close the menu</li><li>R — respawn</li><li>L — leave this game</li></ul>';
  } else {
    content.innerHTML = `<h2>Record</h2><p class="record-status">${isRecording ? 'Recording this session.' : 'Capture a short clip of your session.'}</p><button class="report-submit" type="button">${isRecording ? 'Stop recording' : 'Start recording'}</button>`;
    content.querySelector('button').addEventListener('click', () => {
      isRecording = !isRecording;
      setMenuTab('record');
      showToast(isRecording ? 'Recording started.' : 'Recording stopped.');
    });
  }
}

try {
  clientScene = await initClientScene(canvas, {
    gameId,
    studioPreview,
    parts: studioProject?.parts || [],
    username: account?.username || 'Player',
    rig: avatarState.rig === 'R15' ? 'R15' : 'R6'
  });
} catch (error) {
  document.querySelector('#game-status').textContent = '3D renderer unavailable';
  showToast(error.message || 'Could not load the R6 rig.');
}

function movePlayer(now, delta) {
  moveDirection = { x: 0, z: 0 };
  if (isPaused || document.activeElement === document.querySelector('#chat-input')) return;
  const forward = keyState.has('w') || keyState.has('arrowup') || keyState.has('forward');
  const back = keyState.has('s') || keyState.has('arrowdown') || keyState.has('back');
  const left = keyState.has('a') || keyState.has('arrowleft') || keyState.has('left');
  const right = keyState.has('d') || keyState.has('arrowright') || keyState.has('right');
  const inputX = Number(right) - Number(left) + stickVector.x;
  const inputZ = Number(back) - Number(forward) + stickVector.z;
  const cameraYaw = clientScene?.getCameraYaw() || 0;
  let dx = inputX * Math.cos(cameraYaw) + inputZ * Math.sin(cameraYaw);
  let dz = -inputX * Math.sin(cameraYaw) + inputZ * Math.cos(cameraYaw);
  const length = Math.hypot(dx, dz);
  if (!length) return;
  dx /= length; dz /= length;
  moveDirection = { x: dx, z: dz };
  const speed = 6.5 * delta;
  worldX += dx * speed;
  worldZ += dz * speed;
  if (now - lastNetworkMove > 100 && room) {
    room.send({ type: 'move', x: worldX, z: worldZ });
    lastNetworkMove = now;
  }
}

function frame(now) {
  const delta = Math.min(.05, (now - lastFrame) / 1000);
  lastFrame = now;
  movePlayer(now, delta);
  const jump = jumpUntil > now ? Math.sin((jumpUntil - now) / 580 * Math.PI) : 0;
  clientScene?.update({
    worldX, worldZ, jump, paused: isPaused, dx: moveDirection.x, dz: moveDirection.z,
    localActors: [...remotePlayers.values()]
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function respawn() {
  worldX = 0;
  worldZ = 0;
  jumpUntil = 0;
  if (room) room.send({ type: 'respawn' });
  showToast('You have respawned.');
  closeMenu();
}

function leaveGame() {
  if (room) room.leave();
  if (studioPreview) { location.href = `studio.html?id=${encodeURIComponent(gameId)}`; return; }
  location.href = `game.html?id=${encodeURIComponent(gameId)}`;
}

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'escape') { event.preventDefault(); isPaused ? closeMenu() : openMenu(); return; }
  if (key === 'l' && isPaused) { leaveGame(); return; }
  if (key === 'r' && isPaused) { respawn(); return; }
  if (key === '/' && !isPaused) { event.preventDefault(); setChatOpen(true, true); return; }
  if (key === ' ' && !isPaused && document.activeElement !== document.querySelector('#chat-input')) {
    event.preventDefault();
    if (jumpUntil < performance.now()) jumpUntil = performance.now() + 580;
    return;
  }
  keyState.add(key);
});
document.addEventListener('keyup', (event) => keyState.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => keyState.clear());
document.querySelector('#menu-toggle').addEventListener('click', () => isPaused ? closeMenu() : openMenu());
document.querySelector('#chat-toggle').addEventListener('click', () => setChatOpen(!document.body.classList.contains('chat-active'), true));
document.querySelector('#backpack-toggle').addEventListener('click', () => {
  const open = !document.body.classList.contains('backpack-active');
  document.body.classList.toggle('backpack-active', open);
  document.querySelector('#backpack-toggle').classList.toggle('active', open);
  document.querySelector('#backpack-toggle').setAttribute('aria-pressed', String(open));
});
document.querySelectorAll('[data-menu]').forEach((button) => button.addEventListener('click', () => button.dataset.menu === 'studio' ? openStudio() : openMenu(button.dataset.menu)));
document.querySelectorAll('[data-tab]').forEach((button) => button.addEventListener('click', () => setMenuTab(button.dataset.tab)));
document.querySelector('#resume-button').addEventListener('click', closeMenu);
document.querySelector('#respawn-button').addEventListener('click', respawn);
document.querySelector('#leave-button').addEventListener('click', leaveGame);
document.querySelector('#pause-backdrop').addEventListener('click', (event) => { if (event.target.id === 'pause-backdrop') closeMenu(); });
const stickBase = document.querySelector('#move-stick');
const stickThumb = document.querySelector('#stick-thumb');
let stickPointer = null;
function moveStickThumb(event) {
  const rect = stickBase.getBoundingClientRect();
  const radius = Math.max(1, (Math.min(rect.width, rect.height) - stickThumb.offsetWidth) / 2);
  let dx = event.clientX - (rect.left + rect.width / 2);
  let dy = event.clientY - (rect.top + rect.height / 2);
  const distance = Math.hypot(dx, dy);
  if (distance > radius) { dx *= radius / distance; dy *= radius / distance; }
  stickThumb.style.left = `calc(50% + ${dx}px)`;
  stickThumb.style.top = `calc(50% + ${dy}px)`;
  stickVector.x = dx / radius;
  stickVector.z = dy / radius;
}
function resetStick() {
  stickPointer = null;
  stickVector.x = 0;
  stickVector.z = 0;
  stickThumb.style.left = '50%';
  stickThumb.style.top = '50%';
}
stickBase.addEventListener('pointerdown', (event) => {
  if (isPaused) return;
  event.preventDefault();
  stickPointer = event.pointerId;
  stickBase.setPointerCapture(event.pointerId);
  moveStickThumb(event);
});
stickBase.addEventListener('pointermove', (event) => {
  if (event.pointerId === stickPointer) moveStickThumb(event);
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach((name) => stickBase.addEventListener(name, (event) => {
  if (event.pointerId === stickPointer) resetStick();
}));
document.querySelector('[data-jump]').addEventListener('click', () => {
  if (!isPaused) jumpUntil = performance.now() + 580;
});
document.querySelectorAll('.hotbar button').forEach((button) => button.addEventListener('click', () => {
  document.querySelectorAll('.hotbar button').forEach((item) => item.classList.toggle('selected', item === button));
}));
document.querySelector('#chat-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = document.querySelector('#chat-input');
  const text = input.value.trim();
  if (!text) return;
  addChatLine(account?.username || 'Player', text);
  if (room) room.send({ type: 'chat', text });
  input.value = '';
  setChatOpen(false);
  canvas.focus?.();
});

renderPlayerList();
document.querySelector('#game-status').textContent = 'Connecting';

async function startClient() {
  if (studioPreview || !sessionToken) {
    document.querySelector('#game-status').textContent = studioPreview ? 'Studio play test' : 'Local client';
    return;
  }
  try {
    const response = await fetch('/api/account/me', { headers: { 'x-app-session': sessionToken } });
    const result = await response.json();
    if (!response.ok) {
      const error = new Error(result.error || 'Please log in again.');
      error.status = response.status;
      throw error;
    }
    account = result.account;
    localStorage.setItem('rbx-app-account', JSON.stringify(account));
    renderPlayerList();
    if (window.WebsimSocket?.joinRoom) {
      room = await window.WebsimSocket.joinRoom();
      room.onmessage = (event) => {
        let message;
        try { message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch { return; }
        if (message.type === 'welcome') {
          remotePlayers.clear();
          (message.players || []).forEach((player) => remotePlayers.set(player.id, { ...player, color: npcColors[remotePlayers.size % npcColors.length] }));
          document.querySelector('#game-status').textContent = 'Multiplayer';
          renderPlayerList();
        } else if (message.type === 'join' && message.player) {
          remotePlayers.set(message.player.id, { ...message.player, color: npcColors[remotePlayers.size % npcColors.length] });
          renderPlayerList();
          addChatLine('ROBLOX', `${message.player.username} joined the game.`);
        } else if (message.type === 'leave') {
          const departed = remotePlayers.get(message.id);
          remotePlayers.delete(message.id);
          renderPlayerList();
          if (departed) addChatLine('ROBLOX', `${departed.username} left the game.`);
        } else if (message.type === 'move') {
          const player = remotePlayers.get(message.id);
          if (player) { player.x = message.x; player.z = message.z; }
        } else if (message.type === 'chat') {
          addChatLine(message.from, message.text);
        }
      };
      room.onclose = (event) => {
        document.querySelector('#game-status').textContent = 'Offline client';
        showToast(event.reason || 'Multiplayer connection closed.');
      };
      room.send({ type: 'join', gameId });
    } else {
      document.querySelector('#game-status').textContent = 'Local client';
    }
  } catch (error) {
    if (error.status === 401) {
      localStorage.removeItem('rbx-app-session');
      localStorage.removeItem('rbx-app-account');
      account = null;
      renderPlayerList();
    }
    document.querySelector('#game-status').textContent = account ? 'Offline client' : 'Local client';
    showToast(account ? error.message : `${error.message} Playing locally.`);
  }
}
startClient();
