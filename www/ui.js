import { gameVolumeGain, loadGameSettings, saveGameSettings } from './game-settings.js';

const menuButton = document.getElementById('menu-button');
const chatButton = document.getElementById('chat-button');
const chatIcon = document.getElementById('chat-icon');
const backpackButton = document.getElementById('backpack-button');
const menuPanel = document.getElementById('menu-panel');
const chatPanel = document.getElementById('chat-panel');
const backpackPanel = document.getElementById('backpack-panel');
const backpackSearch = document.getElementById('backpack-search');
const chatInput = document.getElementById('chat-input');
const chatMessages = document.getElementById('chat-messages');
const playerRows = document.getElementById('player-rows');
const menuPlayerRows = document.getElementById('menu-player-rows');
const hudUsername = document.getElementById('hud-username');
const hudAccountLink = document.getElementById('hud-account-link');
const sessionReplacedBanner = document.getElementById('session-replaced');
const connectionStatus = document.getElementById('connection-status');
const connectionStatusText = document.getElementById('connection-status-text');
const connectionServersLink = document.getElementById('connection-servers-link');
const guestEntry = document.getElementById('guest-entry');
const guestEntryForm = document.getElementById('guest-entry-form');
const guestNameInput = document.getElementById('guest-name');
const guestNameOption = document.getElementById('guest-name-option');
const menuWindow = menuPanel.querySelector('.menu-window');
const menuConfirm = document.getElementById('menu-confirm');
const menuConfirmTitle = document.getElementById('menu-confirm-title');
const menuConfirmYes = document.getElementById('menu-confirm-yes');
const menuConfirmNo = document.getElementById('menu-confirm-no');
const cameraModeValue = document.getElementById('camera-mode-value');
const shiftLockValue = document.getElementById('shift-lock-value');
const fullscreenValue = document.getElementById('fullscreen-value');
const orientationValue = document.getElementById('orientation-value');
const graphicsModeValue = document.getElementById('graphics-mode-value');
const settingsPage = document.querySelector('[data-menu-page="settings"]');
const gameSettings = loadGameSettings();
let firstPersonSetting = false;
let volumePreview;
const MENU_ANIMATION_MS = 360;
let placeOwnerUsername = 'woahsim';
let verifiedUsername = '';
document.addEventListener('game:metadata', event => {
  if (event.detail?.publisher && event.detail.publisher !== 'Studio Playtest') {
    placeOwnerUsername = event.detail.publisher.toLowerCase();
    renderPlayers();
  }
});
const host = (() => {
  try {
    return window.parent !== window && window.parent.location.origin === window.location.origin
      ? window.parent.__woahsimHost
      : null;
  } catch { return null; }
})();
Promise.resolve((host?.websim || window.websim)?.getCreator?.()).then(creator => {
  if (!creator?.username) return;
  verifiedUsername = creator.username.toLowerCase();
  if (!new URLSearchParams(location.search).has('place') || new URLSearchParams(location.search).get('place') === 'baseplate') placeOwnerUsername = verifiedUsername;
  renderPlayers();
}).catch(() => {});
const getSocketApi = () => host?.WebsimSocket || window.WebsimSocket;
const isStudioPlaytest = new URLSearchParams(window.location.search).has('studio');

let username = 'Guest';
let displayName = 'Guest';
let menuOpen = false;
let menuCloseTimer = 0;
let confirmationKind = null;
let confirmationTrigger = null;
let chatRevealTimer = 0;
let chatHoverTimer = 0;
let chatBackgroundTimer = 0;
let chatTextTimer = 0;
let chatDraft = '';
const CHAT_BACKGROUND_IDLE_MS = 8000;
const CHAT_TEXT_IDLE_MS = 13000;
const CHAT_HOVER_DELAY_MS = 2000;
const chatHasHover = window.matchMedia('(hover: hover)').matches;
let myConnectionId = null;
let socket = null;
let currentServerId = null;
let joiningRoom = false;
let connectionGeneration = 0;
let sessionTerminated = false;
let connectionReady = false;
let rosterRequestPending = false;
let initialStatePending = false;
let latestLocalState = null;
let lastSentState = null;
let reconnectTimer = 0;
let socketHeartbeatTimer = 0;
let pendingChatTimer = 0;
const pendingChats = [];
const pendingChatMessages = new Map();
const players = new Map();
let guestPlayRequested = false;
let guestUsername = '';
const GUEST_ACCOUNT_KEY = 'woahsim-guest-account';

function leaveCurrentSession() {
  const currentSocket = socket;
  const presence = window.gameServerSession;
  if (presence?.gameId && presence.sessionId && Number.isInteger(presence.serverId)) {
    const leavePayload = {
      ...presence,
      action: 'leave',
      ...(presence.guest ? { guest: true, guestId: presence.guestId, username: presence.username } : {})
    };
    const body = new Blob([JSON.stringify(leavePayload)], { type: 'application/json' });
    if (!navigator.sendBeacon?.('/api/game-presence', body)) {
      fetch('/api/game-presence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(leavePayload), keepalive: true })
        .catch(error => console.warn('Could not send game leave request', error));
    }
  }
  sessionTerminated = true;
  window.gameSessionTerminated = true;
  connectionReady = false;
  window.gameMultiplayerReady = false;
  window.gameServerSession = null;
  clearTimeout(reconnectTimer);
  clearInterval(socketHeartbeatTimer);
  try {
    if (currentSocket) currentSocket.send({ type: 'leave-place' });
  } catch (error) { console.warn('Could not send game leave signal', error); }
  try { currentSocket?.leave?.(); } catch { /* The connection may already be closed. */ }
  socket = null;
  document.dispatchEvent(new Event('game:multiplayer-disconnected'));
}

function loadGuestAccount() {
  try {
    const account = JSON.parse(localStorage.getItem(GUEST_ACCOUNT_KEY) || 'null');
    if (account && /^[0-9a-f-]{36}$/i.test(account.id || '') && typeof account.username === 'string') {
      const cleanName = account.username.trim().slice(0, 20);
      if (cleanName) return { id: account.id, username: cleanName };
    }
  } catch { /* Ask for a name if this device has no saved guest account. */ }
  return null;
}

let savedGuestAccount = loadGuestAccount();

function getGuestId() {
  const key = 'woahsim-guest-id';
  try {
    let id = localStorage.getItem(key);
    if (!/^[0-9a-f-]{36}$/i.test(id || '')) {
      id = crypto.randomUUID();
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    try {
      let id = sessionStorage.getItem(key);
      if (!/^[0-9a-f-]{36}$/i.test(id || '')) {
        id = crypto.randomUUID();
        sessionStorage.setItem(key, id);
      }
      return id;
    } catch { return crypto.randomUUID(); }
  }
}

guestEntryForm.addEventListener('submit', event => {
  event.preventDefault();
  const name = guestNameInput.value.trim().replace(/\s+/g, ' ').slice(0, 20);
  if (!name) { guestNameInput.focus(); return; }
  const account = { id: savedGuestAccount?.id || getGuestId(), username: name };
  savedGuestAccount = account;
  guestUsername = account.username;
  try { localStorage.setItem(GUEST_ACCOUNT_KEY, JSON.stringify(account)); } catch { /* This session can still play without persistence. */ }
  guestPlayRequested = true;
  guestEntry.hidden = true;
  username = guestUsername;
  hudUsername.textContent = username;
  renderPlayers();
  connectChat();
});

guestNameOption.addEventListener('click', () => {
  guestNameInput.value = 'Guest';
  guestEntryForm.requestSubmit();
});

document.addEventListener('game:update-required', () => {
  sessionTerminated = true;
  window.gameSessionTerminated = true;
  connectionReady = false;
  window.gameMultiplayerReady = false;
  window.gameServerSession = null;
  connectionGeneration++;
  clearTimeout(reconnectTimer);
  clearTimeout(pendingChatTimer);
  pendingChats.length = 0;
  failPendingChats('Game updated before this message was delivered.');
  chatInput.disabled = true;
  socket?.leave?.();
  socket = null;
  clearInterval(socketHeartbeatTimer);
});

function setConnectionStatus(message = '', showServers = false, isError = false) {
  connectionStatus.hidden = !message;
  connectionStatus.classList.toggle('is-error', isError);
  connectionStatusText.textContent = message;
  connectionServersLink.hidden = !showServers;
}
connectionServersLink.href = `./preview.html${new URLSearchParams(location.search).has('place') ? `?place=${encodeURIComponent(new URLSearchParams(location.search).get('place'))}` : ''}`;
connectionServersLink.addEventListener('click', event => {
  if (!host) return;
  event.preventDefault();
  host.navigate('preview', { query: connectionServersLink.search });
});

function flushPendingChats() {
  clearTimeout(pendingChatTimer);
  if (!connectionReady || !socket || !pendingChats.length) return;
  const chat = pendingChats.shift();
  try {
    socket.send({ type: 'chat', ...chat });
    const pending = pendingChatMessages.get(chat.clientMessageId);
    if (pending) {
      pending.sent = true;
      pending.line.classList.remove('pending', 'delayed');
      document.dispatchEvent(new CustomEvent('game:chat-bubble', {
        detail: { text: chat.text, playerId: myConnectionId }
      }));
    }
  }
  catch (error) {
    pendingChats.unshift(chat);
    console.warn('Could not send chat message', error);
    setConnectionStatus('Connection lost. Rejoining…', false, true);
    pendingChatTimer = setTimeout(flushPendingChats, 1000);
    return;
  }
  if (pendingChats.length) pendingChatTimer = setTimeout(flushPendingChats, 700);
}

function failPendingChats(reason) {
  for (const { line, timer } of pendingChatMessages.values()) {
    clearTimeout(timer);
    line.classList.remove('pending', 'delayed');
    line.classList.add('failed');
    line.title = reason;
  }
  pendingChatMessages.clear();
}

function sendLocalState(force = false) {
  if (!connectionReady || !socket || !latestLocalState || sessionTerminated) return;
  const state = latestLocalState;
  const previous = lastSentState;
  if (!force && previous &&
      Math.abs(state.x - previous.x) < 0.02 &&
      Math.abs(state.y - previous.y) < 0.02 &&
      Math.abs(state.z - previous.z) < 0.02 &&
      Math.abs(state.yaw - previous.yaw) < 0.005 &&
      state.action === previous.action && state.equippedToolId === previous.equippedToolId) return;
  socket.send({ type: 'state', ...state });
  lastSentState = { ...state };
}

document.addEventListener('game:player-state', (event) => {
  latestLocalState = event.detail;
  sendLocalState(initialStatePending);
  initialStatePending = false;
});
document.addEventListener('game:sword-swing-local', event => {
  if (connectionReady && socket && !sessionTerminated) socket.send({ type: 'sword-swing', toolId: event.detail?.toolId, targetId: event.detail?.targetId });
});
document.addEventListener('game:avatar-changed', (event) => {
  if (connectionReady && socket) socket.send({ type: 'avatar', avatar: event.detail });
});

function finishMenuClose() {
  if (menuOpen) return;
  clearTimeout(menuCloseTimer);
  menuPanel.hidden = true;
  menuButton.classList.remove('menu-active');
}

menuWindow.addEventListener('transitionend', (event) => {
  if (event.target === menuWindow && event.propertyName === 'transform') finishMenuClose();
});

function emitPlayerRoster() {
  const detail = { players: [...players.values()], localPlayerId: myConnectionId };
  window.gameMultiplayerRoster = detail;
  document.dispatchEvent(new CustomEvent('game:player-roster', { detail }));
}

// Roblox's legacy CoreScripts chat palette and username color calculation.
const nameColors = [
  '#fd2943', '#01a2ff', '#02b857', '#6b327c',
  '#da8541', '#f5cd30', '#e8bac8', '#d7c59a'
];
function getNameColor(name) {
  let value = 0;
  for (let index = 0; index < name.length; index++) {
    let reverseIndex = name.length - index;
    if (name.length % 2 === 1) reverseIndex--;
    const characterValue = name.charCodeAt(index);
    value += reverseIndex % 4 >= 2 ? -characterValue : characterValue;
  }
  return nameColors[((value % nameColors.length) + nameColors.length) % nameColors.length];
}

function clearMenuConfirmation(restoreFocus = false) {
  if (!confirmationKind) return;
  menuConfirm.hidden = true;
  menuWindow.hidden = false;
  confirmationKind = null;
  if (restoreFocus) confirmationTrigger?.focus();
  confirmationTrigger = null;
}

function showMenuConfirmation(kind, trigger) {
  confirmationKind = kind;
  confirmationTrigger = trigger;
  const leaving = kind === 'leave';
  menuConfirmTitle.textContent = leaving
    ? 'Are you sure you want to leave the game?'
    : 'Are you sure you want to reset your character?';
  menuConfirmYes.textContent = leaving ? 'Leave' : 'Reset';
  menuConfirmNo.textContent = leaving ? "Don't Leave" : "Don't Reset";
  menuWindow.hidden = true;
  menuConfirm.hidden = false;
  menuConfirmYes.focus();
}

function setMenuOpen(open) {
  if (open === menuOpen) return;
  menuOpen = open;
  clearTimeout(menuCloseTimer);
  if (!open) clearMenuConfirmation();
  menuButton.setAttribute('aria-expanded', String(open));
  document.dispatchEvent(new CustomEvent('game:menu-state-changed', { detail: { open } }));
  if (open) {
    setChatOpen(false);
    menuPanel.hidden = false;
    menuWindow.getBoundingClientRect();
    menuPanel.classList.add('is-open');
    menuButton.classList.add('menu-active');
    backpackPanel.hidden = true;
    backpackButton.setAttribute('aria-expanded', 'false');
    backpackSearch.blur();
    chatInput.blur();
  } else {
    menuPanel.classList.remove('is-open');
    menuCloseTimer = setTimeout(finishMenuClose, MENU_ANIMATION_MS + 50);
  }
}

function setChatOpen(open) {
  clearTimeout(chatRevealTimer);
  clearTimeout(chatHoverTimer);
  clearChatFadeTimers();
  chatPanel.hidden = !open;
  chatButton.setAttribute('aria-expanded', String(open));
  chatIcon.src = open ? 'data:image/png;base64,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' : 'data:image/png;base64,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';
  chatPanel.classList.remove('is-idle-ui', 'is-idle-text', 'is-hover-revealed', 'is-opening-hover');
  if (open) {
    updateChatTyping();
    scheduleChatFade();
  } else chatInput.blur();
}

function clearChatFadeTimers() {
  clearTimeout(chatBackgroundTimer);
  clearTimeout(chatTextTimer);
}

function updateChatTyping() {
  chatPanel.classList.toggle('is-typing', chatInput.value.length > 0);
}

function chatIsHovered() {
  return chatHasHover && (chatButton.matches(':hover') || chatPanel.matches(':hover'));
}

function scheduleChatFade() {
  clearChatFadeTimers();
  if (chatPanel.hidden || !chatHasHover || chatPanel.matches(':hover') || document.activeElement === chatInput) return;
  if (!chatPanel.classList.contains('is-idle-ui')) {
    chatBackgroundTimer = setTimeout(() => chatPanel.classList.add('is-idle-ui'), CHAT_BACKGROUND_IDLE_MS);
  }
  if (!chatPanel.classList.contains('is-idle-text')) {
    const delay = chatPanel.classList.contains('is-idle-ui') ? CHAT_TEXT_IDLE_MS - CHAT_BACKGROUND_IDLE_MS : CHAT_TEXT_IDLE_MS;
    chatTextTimer = setTimeout(() => chatPanel.classList.add('is-idle-text'), delay);
  }
}

function wakeChat() {
  if (chatPanel.hidden) return;
  clearTimeout(chatHoverTimer);
  chatPanel.classList.remove('is-idle-ui', 'is-idle-text');
  scheduleChatFade();
}

function fadeChatUi() {
  if (chatPanel.hidden || !chatHasHover || chatPanel.matches(':hover') || document.activeElement === chatInput) return;
  clearChatFadeTimers();
  chatPanel.classList.add('is-idle-ui');
  scheduleChatFade();
}

function beginChatHover() {
  if (!chatHasHover) return;
  clearChatFadeTimers();
  if (!chatPanel.classList.contains('is-idle-ui') && !chatPanel.classList.contains('is-idle-text')) return;
  clearTimeout(chatHoverTimer);
  chatHoverTimer = setTimeout(() => {
    if (!chatPanel.hidden && chatIsHovered()) {
      chatPanel.classList.add('is-hover-revealed');
      wakeChat();
    }
  }, CHAT_HOVER_DELAY_MS);
}

function endChatHover() {
  clearTimeout(chatRevealTimer);
  clearTimeout(chatHoverTimer);
  requestAnimationFrame(() => {
    if (chatPanel.matches(':hover')) return;
    chatPanel.classList.remove('is-opening-hover');
    if (document.activeElement === chatInput) {
      clearChatFadeTimers();
      return;
    }
    fadeChatUi();
  });
}

function setBackpackOpen(open) {
  backpackPanel.hidden = !open;
  document.getElementById('game').classList.toggle('inventory-open', open);
  backpackButton.setAttribute('aria-expanded', String(open));
  if (open) {
    setMenuOpen(false);
    setChatOpen(false);
  } else {
    backpackSearch.blur();
  }
}

function renderPlayers() {
  const entries = [...players.values()];
  entries.sort((a, b) => Number(b.id === myConnectionId) - Number(a.id === myConnectionId));
  playerRows.replaceChildren();
  menuPlayerRows.replaceChildren();
  for (const player of entries) {
    const playerBadgeName = String(player.avatarUsername || player.username || '').toLowerCase();
    const hasEveryBadge = playerBadgeName === 'blowbrix' || (verifiedUsername && playerBadgeName === verifiedUsername);
    const isPlaceOwner = playerBadgeName === placeOwnerUsername || hasEveryBadge;
    const makeOwnerBadge = (menu = false) => {
      if (!isPlaceOwner) return null;
      const badge = document.createElement('img');
      badge.className = menu ? 'place-owner-badge place-owner-badge-menu' : 'place-owner-badge';
      badge.src = 'uploads/IMG_4429.png';
      badge.alt = '';
      badge.title = 'BRIXTOPIA creator';
      return badge;
    };
    const makeVerifiedBadge = (menu = false) => {
      if (!hasEveryBadge && (!verifiedUsername || playerBadgeName !== verifiedUsername)) return null;
      const badge = document.createElement('img');
      badge.className = menu ? 'verified-player-badge verified-player-badge-menu' : 'verified-player-badge';
      badge.src = 'uploads/IMG_4647.png';
      badge.alt = '';
      badge.title = 'Verified';
      return badge;
    };

    const row = document.createElement('div');
    row.className = 'player-row';
    const playerName = document.createElement('span');
    playerName.className = 'player-row-name';
    playerName.textContent = player.displayName || player.username;
    row.append(playerName);
    const verifiedBadge = makeVerifiedBadge();
    const badge = makeOwnerBadge();
    if (verifiedBadge) row.append(verifiedBadge);
    if (badge) row.append(badge);
    if (hasEveryBadge) {
      const customBadge = document.createElement('img');
      customBadge.className = 'verified-player-badge';
      customBadge.src = 'uploads/IMG_4654-2.webp';
      customBadge.alt = '';
      customBadge.title = 'CEWLEST_KID badge';
      row.append(customBadge);
    }
    playerRows.append(row);

    const menuRow = document.createElement('div');
    menuRow.className = 'menu-player-row';
    const avatar = (player.avatarUsername || player.username) === 'Guest' ? document.createElement('span') : document.createElement('img');
    avatar.className = 'menu-avatar';
    if (avatar instanceof HTMLImageElement) {
      avatar.src = `https://images.websim.com/avatar/${encodeURIComponent(player.avatarUsername || player.username)}`;
      avatar.alt = '';
    }
    const name = document.createElement('span');
    name.className = 'menu-player-name';
    name.textContent = player.displayName || player.username;
    const view = document.createElement('button');
    view.type = 'button';
    view.textContent = 'View';
    view.disabled = player.username === 'Guest';
    if (!view.disabled) view.addEventListener('click', () => {
      const query = `?user=${encodeURIComponent(player.username)}`;
      if (host) host.navigate('profile', { query });
      else window.location.href = `./profile.html${query}`;
    });
    const friend = document.createElement('button');
    friend.type = 'button';
    friend.className = 'friend-action';
    friend.textContent = 'Add Friend';
    const targetUsername = String(player.username || 'Guest');
    friend.disabled = targetUsername === 'Guest' || targetUsername.toLowerCase() === username.toLowerCase();
    if (targetUsername.toLowerCase() === username.toLowerCase()) friend.textContent = 'You';
    friend.addEventListener('click', async () => {
      friend.disabled = true;
      try {
        const response = await fetch('/api/friends', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: targetUsername }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not add friend');
        friend.textContent = result.status === 'friends' ? 'Friends' : result.status === 'incoming' ? 'Accept on Profile' : 'Request Sent';
      } catch (error) {
        friend.textContent = error.message;
        setTimeout(() => { friend.textContent = 'Add Friend'; friend.disabled = false; }, 1800);
      }
    });
    const menuBadge = makeOwnerBadge(true);
    menuRow.append(avatar);
    menuRow.append(name);
    const menuVerifiedBadge = makeVerifiedBadge(true);
    if (menuVerifiedBadge) menuRow.append(menuVerifiedBadge);
    if (menuBadge) menuRow.append(menuBadge);
    if (hasEveryBadge) {
      const customMenuBadge = document.createElement('img');
      customMenuBadge.className = 'verified-player-badge verified-player-badge-menu';
      customMenuBadge.src = 'uploads/IMG_4654-2.webp';
      customMenuBadge.alt = '';
      customMenuBadge.title = 'CEWLEST_KID badge';
      menuRow.append(customMenuBadge);
    }
    menuRow.append(friend, view);
    menuPlayerRows.append(menuRow);
  }
}

function appendChat(from, message, system = false, automatic = false, variant = '') {
  const line = document.createElement('div');
  line.className = system ? 'chat-line system' : automatic ? 'chat-line automatic' : 'chat-line';
  if (variant) line.classList.add(variant);
  if (system || automatic) {
    line.textContent = message;
  } else {
    const name = document.createElement('strong');
    name.textContent = `[${from}]: `;
    name.style.color = getNameColor(from);
    line.append(name, document.createTextNode(message));
  }
  chatMessages.append(line);
  while (chatMessages.children.length > 40) chatMessages.firstElementChild.remove();
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return line;
}

function queueChatMessage(message) {
  const clientMessageId = crypto.randomUUID();
  const line = appendChat(username, message);
  line.classList.add('pending');
  const timer = setTimeout(() => {
    const pending = pendingChatMessages.get(clientMessageId);
    if (!pending) return;
    if (pending.sent) {
      line.classList.remove('pending', 'delayed');
      line.classList.add('failed');
      line.title = 'The server did not confirm this message.';
      pendingChatMessages.delete(clientMessageId);
    } else {
      line.classList.add('delayed');
    }
  }, 8000);
  pendingChatMessages.set(clientMessageId, { line, timer, text: message, sent: false });
  if (!isStudioPlaytest && getSocketApi()) {
    pendingChats.push({ text: message, clientMessageId });
    if (connectionReady && socket) flushPendingChats();
  } else {
    clearTimeout(timer);
    pendingChatMessages.delete(clientMessageId);
    line.classList.remove('pending');
    document.dispatchEvent(new CustomEvent('game:chat-bubble', {
      detail: { text: message, playerId: myConnectionId }
    }));
  }
}

function settleOwnChat(message) {
  const entryId = message.clientMessageId && pendingChatMessages.has(message.clientMessageId)
    ? message.clientMessageId
    : !message.clientMessageId && message.id === myConnectionId ? pendingChatMessages.keys().next().value : null;
  if (!entryId) return false;
  const pending = pendingChatMessages.get(entryId);
  clearTimeout(pending.timer);
  pending.line.lastChild.textContent = message.text;
  pending.line.classList.remove('pending', 'delayed');
  pendingChatMessages.delete(entryId);
  return true;
}

appendChat('', "Please chat '/?' for a list of commands", false, true);

menuButton.addEventListener('click', () => setMenuOpen(!menuOpen));
document.querySelectorAll('.menu-tab').forEach((tab) => tab.addEventListener('click', () => {
  document.querySelectorAll('.menu-tab').forEach((item) => item.classList.toggle('active', item === tab));
  document.querySelectorAll('.menu-page').forEach((page) => { page.hidden = page.dataset.menuPage !== tab.dataset.menuTab; });
}));
chatButton.addEventListener('mouseenter', () => {
  if (!chatHasHover) return;
  if (menuOpen || !backpackPanel.hidden) return;
  if (!chatPanel.hidden) {
    beginChatHover();
    return;
  }
  clearTimeout(chatRevealTimer);
  chatRevealTimer = setTimeout(() => {
    if (chatButton.matches(':hover') && !menuOpen && backpackPanel.hidden) {
      setChatOpen(true);
      chatPanel.classList.add('is-hover-revealed', 'is-idle-ui', 'is-opening-hover');
      requestAnimationFrame(() => requestAnimationFrame(() => {
        chatPanel.classList.remove('is-opening-hover');
        if (!chatPanel.hidden && chatIsHovered()) chatPanel.classList.remove('is-idle-ui');
      }));
    }
  }, CHAT_HOVER_DELAY_MS);
});
chatButton.addEventListener('mouseleave', endChatHover);
chatPanel.addEventListener('mouseenter', beginChatHover);
chatPanel.addEventListener('mouseleave', endChatHover);
chatPanel.addEventListener('focusin', () => {
  chatPanel.classList.remove('is-hover-revealed');
  wakeChat();
});
chatPanel.addEventListener('focusout', () => requestAnimationFrame(scheduleChatFade));
chatInput.addEventListener('focus', () => {
  if (!chatDraft) return;
  chatInput.value = chatDraft;
  chatDraft = '';
  updateChatTyping();
});
chatInput.addEventListener('blur', () => {
  if (!chatInput.value) return;
  chatDraft = chatInput.value;
  chatInput.value = '';
  updateChatTyping();
  fadeChatUi();
});
chatInput.addEventListener('input', () => {
  updateChatTyping();
  wakeChat();
});
chatInput.addEventListener('keydown', wakeChat);
chatButton.addEventListener('click', () => {
  setMenuOpen(false);
  if (!backpackPanel.hidden) setBackpackOpen(false);
  if (chatPanel.hidden || chatPanel.classList.contains('is-hover-revealed') || chatPanel.classList.contains('is-opening-hover')) {
    setChatOpen(true);
    chatInput.focus();
  } else {
    setChatOpen(false);
  }
});
backpackButton.addEventListener('click', () => setBackpackOpen(backpackPanel.hidden));
document.getElementById('resume-button').addEventListener('click', () => setMenuOpen(false));
function updateSettingsDisplay() {
  shiftLockValue.textContent = gameSettings.shiftLockEnabled ? 'On' : 'Off';
  cameraModeValue.textContent = firstPersonSetting ? 'First Person' : 'Default (Classic)';
  graphicsModeValue.textContent = gameSettings.graphicsMode === 'manual' ? 'Manual' : 'Automatic';
  const qualityRow = document.getElementById('graphics-quality-row');
  qualityRow.classList.toggle('is-automatic', gameSettings.graphicsMode !== 'manual');
  qualityRow.querySelectorAll('button').forEach(button => { button.disabled = gameSettings.graphicsMode !== 'manual'; });
  settingsPage.querySelectorAll('[data-scale]').forEach(scale => {
    const setting = scale.dataset.scale;
    scale.querySelectorAll('button').forEach(button => {
      const active = Number(button.dataset.level) <= gameSettings[setting];
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(Number(button.dataset.level) === gameSettings[setting]));
    });
  });
}

function previewVolume() {
  if (volumePreview) {
    volumePreview.pause();
    volumePreview.currentTime = 0;
  }
  volumePreview = new Audio('data:audio/ogg;base64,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');
  volumePreview.volume = gameVolumeGain(gameSettings.volume);
  volumePreview.play().catch(() => {});
}

function changeGameSetting(setting, value) {
  if (setting === 'camera') {
    firstPersonSetting = !firstPersonSetting;
    updateSettingsDisplay();
    setMenuOpen(false);
    document.dispatchEvent(new CustomEvent('game:camera-mode', { detail: { firstPerson: firstPersonSetting } }));
    return;
  }
  if (setting === 'fullscreen') {
    if (Boolean(value) !== isFullscreen()) toggleFullscreen();
    return;
  }
  if (setting === 'orientation') {
    if (Boolean(value)) enableHorizontalMode();
    else disableHorizontalMode();
    return;
  }
  if (setting === 'graphicsMode') gameSettings.graphicsMode = gameSettings.graphicsMode === 'automatic' ? 'manual' : 'automatic';
  else if (setting === 'shiftLockEnabled') gameSettings.shiftLockEnabled = Boolean(value);
  else {
    if (setting === 'graphicsQuality' && gameSettings.graphicsMode !== 'manual') return;
    gameSettings[setting] = Math.max(setting === 'volume' ? 0 : 1, Math.min(10, value));
  }
  saveGameSettings(gameSettings);
  updateSettingsDisplay();
  document.dispatchEvent(new CustomEvent('game:settings-changed', { detail: { ...gameSettings } }));
  if (setting === 'volume') previewVolume();
}

settingsPage.querySelectorAll('[data-scale]').forEach(scale => {
  const setting = scale.dataset.scale;
  const firstLevel = setting === 'volume' ? 0 : 1;
  for (let level = firstLevel; level <= 10; level++) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.level = String(level);
    button.setAttribute('aria-label', setting === 'volume' && level === 0
      ? 'Volume 0, muted'
      : `${setting === 'graphicsQuality' ? 'Graphics quality' : setting === 'sensitivity' ? 'Mouse sensitivity' : 'Volume'} ${level}`);
    button.addEventListener('click', () => changeGameSetting(setting, level));
    scale.append(button);
  }
});
settingsPage.querySelectorAll('.settings-arrow[data-setting]').forEach(button => {
  button.addEventListener('click', () => {
    const { setting } = button.dataset;
    const delta = Number(button.dataset.delta);
    changeGameSetting(setting, setting === 'fullscreen' || setting === 'shiftLockEnabled' || setting === 'orientation' ? delta > 0 : gameSettings[setting] + delta);
  });
});
updateSettingsDisplay();
function isFullscreen() {
  return Boolean(
    document.fullscreenElement ||
    document.webkitFullscreenElement ||
    document.webkitCurrentFullScreenElement ||
    document.webkitIsFullScreen
  );
}
function updateFullscreenButton() {
  const enabled = isFullscreen();
  fullscreenValue.textContent = enabled ? 'On' : 'Off';
}
function updateOrientationButton() {
  const isLandscape = window.matchMedia('(orientation: landscape)').matches;
  orientationValue.textContent = horizontalModeRequested
    ? (isLandscape ? 'On' : 'Turning…')
    : 'Off';
}
let horizontalModeRequested = false;
async function enableHorizontalMode() {
  const orientation = window.screen?.orientation;
  if (!orientation?.lock) {
    orientationValue.textContent = 'Rotate device';
    return;
  }
  horizontalModeRequested = true;
  orientationValue.textContent = 'Turning…';
  try {
    if (!isFullscreen()) {
      const root = document.documentElement;
      const request = root.requestFullscreen || root.webkitRequestFullscreen || root.webkitRequestFullScreen;
      await request?.call(root);
    }
    await orientation.lock('landscape');
    updateOrientationButton();
  } catch (error) {
    horizontalModeRequested = false;
    orientationValue.textContent = 'Rotate device';
    console.warn('Horizontal mode could not be enabled', error);
  }
}
function disableHorizontalMode() {
  horizontalModeRequested = false;
  try { window.screen?.orientation?.unlock?.(); } catch (error) {
    console.warn('Screen orientation could not be unlocked', error);
  }
  updateOrientationButton();
}
window.matchMedia('(orientation: landscape)').addEventListener('change', updateOrientationButton);
window.screen?.orientation?.addEventListener?.('change', updateOrientationButton);
let lockedKeyboard = null;
let keyboardLockPending = null;
async function lockEscapeInFullscreen() {
  const contexts = host ? [window.parent, window] : [window];
  for (const context of contexts) {
    const keyboard = context.navigator?.keyboard;
    if (!keyboard?.lock) continue;
    try {
      await keyboard.lock(['Escape']);
      if (!isFullscreen()) {
        keyboard.unlock();
        return;
      }
      lockedKeyboard = keyboard;
      return;
    } catch (error) {
      console.warn('Could not reserve Escape for the game', error);
    }
  }
}
function handleFullscreenChange() {
  updateFullscreenButton();
  if (isFullscreen()) {
    if (!lockedKeyboard && !keyboardLockPending) {
      keyboardLockPending = lockEscapeInFullscreen().finally(() => { keyboardLockPending = null; });
    }
  } else {
    lockedKeyboard?.unlock();
    lockedKeyboard = null;
    if (horizontalModeRequested) disableHorizontalMode();
  }
}
async function toggleFullscreen() {
  try {
    if (isFullscreen()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen || document.webkitCancelFullScreen;
      await exit?.call(document);
    } else {
      const root = document.documentElement;
      const request = root.requestFullscreen || root.webkitRequestFullscreen || root.webkitRequestFullScreen;
      if (request === root.requestFullscreen) {
        try {
          await request.call(root, { keyboardLock: 'browser' });
        } catch (error) {
          if (error?.name !== 'NotSupportedError') throw error;
          await request.call(root);
        }
      } else {
        await request?.call(root);
      }
    }
  } catch (error) {
    console.warn('Fullscreen could not be changed', error);
  }
  updateFullscreenButton();
}
document.addEventListener('fullscreenchange', handleFullscreenChange);
document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
updateFullscreenButton();
updateOrientationButton();
document.addEventListener('game:camera-mode-changed', (event) => {
  firstPersonSetting = Boolean(event.detail?.firstPerson);
  updateSettingsDisplay();
});
const leaveButton = document.getElementById('leave-button');
const resetButton = document.getElementById('reset-button');
leaveButton.addEventListener('click', () => showMenuConfirmation('leave', leaveButton));
resetButton.addEventListener('click', () => showMenuConfirmation('reset', resetButton));
menuConfirmNo.addEventListener('click', () => clearMenuConfirmation(true));
menuConfirmYes.addEventListener('click', () => {
  const kind = confirmationKind;
  setMenuOpen(false);
  if (kind === 'leave') {
    leaveCurrentSession();
    if (new URLSearchParams(window.location.search).has('studio')) window.parent.postMessage({ type: 'studio:stop' }, window.location.origin);
    else if (host) host.navigate('home');
    else window.location.href = './index.html';
  } else if (kind === 'reset') {
    document.dispatchEvent(new Event('game:reset'));
  }
});

function handleEscapeKey() {
  if (confirmationKind) {
    clearMenuConfirmation(true);
    return;
  }
  const typing = document.activeElement instanceof HTMLElement && document.activeElement.matches('input, textarea, [contenteditable="true"]');
  if (menuOpen) setMenuOpen(false);
  else if (!backpackPanel.hidden) setBackpackOpen(false);
  else if (typing) {
    chatInput.blur();
    document.dispatchEvent(new Event('game:chat-resume-camera'));
  } else setMenuOpen(true);
}
function handleParentFullscreenKeydown(event) {
  if (event.key !== 'Escape' || !isFullscreen()) return;
  event.preventDefault();
  handleEscapeKey();
}
if (host) window.parent.document.addEventListener('keydown', handleParentFullscreenKeydown);

document.addEventListener('keydown', (event) => {
  if (event.key === 'F11' && isFullscreen()) {
    event.preventDefault();
    if (!event.repeat) toggleFullscreen();
    return;
  }
  if (event.key === 'Escape' && isFullscreen()) event.preventDefault();
  if (confirmationKind) {
    if (event.key === 'Escape') handleEscapeKey();
    return;
  }
  const typing = event.target instanceof HTMLElement && event.target.matches('input, textarea, [contenteditable="true"]');
  const onControl = event.target instanceof HTMLElement && event.target.closest('button, a, select, [role="button"]');
  if (event.code === 'Backquote' && !typing && !event.repeat) {
    event.preventDefault();
    setBackpackOpen(backpackPanel.hidden);
  } else if ((event.key === '/' || (event.key === 'Enter' && !onControl)) && !typing && menuPanel.hidden) {
    event.preventDefault();
    setChatOpen(true);
    chatInput.focus();
  } else if (event.key === 'Escape') {
    handleEscapeKey();
  }
});

document.getElementById('chat-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const message = chatInput.value.trim();
  chatInput.value = '';
  updateChatTyping();
  chatInput.blur();
  document.dispatchEvent(new Event('game:chat-resume-camera'));
  if (!message || sessionTerminated) return;
  fadeChatUi();
  if (/^\/e\s+(dance|dance2|dance3|hello|wave)$/i.test(message)) {
    appendChat('', "Emotes aren't currently available.", true, false, 'emote-notice');
  } else if (message === '/help' || message === '/?') {
    appendChat('', 'Chat commands: /help and /clear.', true);
  } else if (message === '/clear') {
    chatMessages.replaceChildren();
  } else queueChatMessage(message);
});

async function loadUsername() {
  let hasRegisteredAccount = false;
  try {
    const account = JSON.parse(localStorage.getItem('rbx-app-account') || 'null');
    const registeredName = typeof account?.username === 'string' ? account.username.trim() : '';
    if (registeredName) {
      username = registeredName;
      displayName = registeredName;
      hasRegisteredAccount = true;
    }
  } catch { /* Fall back to the Websim profile when no local account is saved. */ }
  if (hasRegisteredAccount) {
    hudUsername.textContent = displayName;
    renderPlayers();
    return;
  }
  try {
    const user = host?.user || await (host?.websim || window.websim)?.getUser();
    if (user?.username && user.username !== 'anonymous') {
      username = user.username;
      displayName = user.username;
      try {
        const response = await fetch('/api/profile');
        if (response.ok) {
          const profile = await response.json();
          username = profile.username || username;
          displayName = profile.displayName || username;
        }
      } catch { /* Use the connected Websim name. */ }
    }
    else if (hudAccountLink) hudAccountLink.hidden = false;
  } catch (error) {
    console.warn('Could not load Websim username', error);
    if (hudAccountLink) hudAccountLink.hidden = false;
  }
  hudUsername.textContent = displayName;
  renderPlayers();
}

async function connectChat() {
  const gameParams = new URLSearchParams(window.location.search);
  const gameId = gameParams.get('place') || 'baseplate';
  if (isStudioPlaytest) {
    window.gameMultiplayerReady = false;
    setConnectionStatus('Multiplayer is unavailable in Studio Playtest. Publish the game to play with friends.', false, true);
    return;
  }
  let signedIn = false;
  try {
    const visitor = host?.user || await (host?.websim || window.websim)?.getUser();
    signedIn = !!visitor?.id && visitor.username !== 'anonymous';
  } catch { /* A visitor can still choose the explicit guest option. */ }
  const guestOptIn = !signedIn && guestPlayRequested;
  if (!signedIn && !guestOptIn) {
    savedGuestAccount = loadGuestAccount();
    guestNameInput.value = savedGuestAccount?.username || '';
    const revealGuestEntry = () => {
      guestEntry.hidden = false;
      if (!savedGuestAccount) guestNameInput.focus();
    };
    if (window.gameLoadingComplete) revealGuestEntry();
    else document.addEventListener('game:loading-complete', revealGuestEntry, { once: true });
    setConnectionStatus();
    return;
  }
  guestEntry.hidden = true;
  const guestId = guestOptIn ? (savedGuestAccount?.id || getGuestId()) : null;
  const joinUsername = guestOptIn ? (guestUsername || savedGuestAccount?.username || '') : null;
  if (guestOptIn) {
    // Guests play locally instead of waiting for a multiplayer service.
    window.gameMultiplayerReady = false;
    window.gameServerSession = null;
    setConnectionStatus();
    return;
  }
  const socketApi = getSocketApi();
  if (!socketApi) {
    setConnectionStatus('Waiting for multiplayer service…');
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connectChat, 1500);
    return;
  }
  if (sessionTerminated || joiningRoom || socket) return;
  joiningRoom = true;
  setConnectionStatus();
  const generation = ++connectionGeneration;
  try {
    const preferredServerId = Number(gameParams.get('server'));
    const requestedServerId = () => currentServerId || (Number.isInteger(preferredServerId) && preferredServerId >= 1 && preferredServerId <= 9999 ? preferredServerId : undefined);
    const joined = await socketApi.joinRoom();
    if (sessionTerminated || generation !== connectionGeneration) {
      joined.leave?.();
      return;
    }
    socket = joined;
    let joinSessionId = null;
    const sendJoin = () => {
      joinSessionId = crypto.randomUUID();
      joined.send({ type: 'join-place', placeId: gameId, serverId: requestedServerId(), sessionId: joinSessionId, guest: guestOptIn, guestId, guestUsername: joinUsername });
    };
    joined.onmessage = (event) => {
      if (sessionTerminated || socket !== joined) return;
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (!message || typeof message !== 'object') return;
      if (message.type === 'session-conflict') {
        const reason = message.reason || 'This account is already playing in another tab.';
        sessionTerminated = true;
        window.gameSessionTerminated = true;
        connectionReady = false;
        window.gameMultiplayerReady = false;
        window.gameServerSession = null;
        clearInterval(socketHeartbeatTimer);
        failPendingChats(reason);
        setConnectionStatus(reason, false, true);
        socket = null;
        try { joined.leave?.(); } catch { /* Already closing. */ }
        document.dispatchEvent(new Event('game:session-replaced'));
      } else if (message.type === 'welcome') {
        if (!Array.isArray(message.players)) return;
        setConnectionStatus();
        const reconnecting = myConnectionId !== null;
        myConnectionId = message.id;
        connectionReady = true;
        clearInterval(socketHeartbeatTimer);
        socketHeartbeatTimer = setInterval(() => {
          if (socket === joined && connectionReady && !sessionTerminated) joined.send({ type: 'heartbeat' });
        }, 20000);
        rosterRequestPending = false;
        initialStatePending = true;
        lastSentState = null;
        players.clear();
        for (const player of message.players) players.set(player.id, player);
        window.gameNetworkAvatar = players.get(message.id)?.avatar || null;
        if (window.gameNetworkAvatar) {
          document.dispatchEvent(new CustomEvent('game:network-avatar', {
            detail: window.gameNetworkAvatar
          }));
        }
        window.gameMultiplayerReady = true;
        currentServerId = message.serverId;
        window.gameServerSession = { gameId, serverId: currentServerId, sessionId: joinSessionId, guest: guestOptIn, guestId, username: joinUsername };
        document.dispatchEvent(new CustomEvent('game:server-joined', { detail: window.gameServerSession }));
        renderPlayers();
        document.dispatchEvent(new CustomEvent('game:connection-id', {
          detail: { id: myConnectionId, reconnecting }
        }));
        emitPlayerRoster();
        document.dispatchEvent(new Event('game:multiplayer-ready'));
        if (window.gameAvatarLoaded && window.gameCurrentAvatar) {
          joined.send({ type: 'avatar', avatar: window.gameCurrentAvatar });
        }
        flushPendingChats();
      } else if (message.type === 'join') {
        if (!message.player || typeof message.player.id !== 'string') return;
        players.set(message.player.id, message.player);
        renderPlayers();
        emitPlayerRoster();
        document.dispatchEvent(new CustomEvent('game:player-snapshot', {
          detail: { players: [message.player], localPlayerId: myConnectionId }
        }));
      } else if (message.type === 'player-update') {
        if (!message.player || typeof message.player.id !== 'string') return;
        players.set(message.player.id, message.player);
        renderPlayers();
        emitPlayerRoster();
        document.dispatchEvent(new CustomEvent('game:player-snapshot', {
          detail: { players: [message.player], localPlayerId: myConnectionId }
        }));
      } else if (message.type === 'roster') {
        if (!Array.isArray(message.players)) return;
        rosterRequestPending = false;
        players.clear();
        for (const player of message.players) {
          if (player && typeof player.id === 'string') players.set(player.id, player);
        }
        renderPlayers();
        emitPlayerRoster();
        document.dispatchEvent(new CustomEvent('game:player-snapshot', {
          detail: { players: [...players.values()], localPlayerId: myConnectionId }
        }));
      } else if (message.type === 'left') {
        players.delete(message.id);
        renderPlayers();
        document.dispatchEvent(new CustomEvent('game:player-left', { detail: { id: message.id } }));
        emitPlayerRoster();
      } else if (message.type === 'chat') {
        const ownMessage = settleOwnChat(message);
        if (!ownMessage) {
          appendChat(message.from, message.text);
          document.dispatchEvent(new CustomEvent('game:chat-bubble', {
            detail: { text: message.text, playerId: message.id }
          }));
        }
      } else if (message.type === 'chat-error') {
        const pending = pendingChatMessages.get(message.clientMessageId);
        if (pending) {
          clearTimeout(pending.timer);
          pending.line.classList.remove('pending', 'delayed');
          pending.line.classList.add('failed');
          pending.line.title = message.reason || 'Message was not delivered.';
          pendingChatMessages.delete(message.clientMessageId);
        }
      } else if (message.type === 'player-correction') {
        document.dispatchEvent(new CustomEvent('game:player-correction', {
          detail: { x: message.x, y: message.y, z: message.z }
        }));
      } else if (message.type === 'sword-swing') {
        document.dispatchEvent(new CustomEvent('game:sword-swing-remote', { detail: { id: message.id } }));
      } else if (message.type === 'sword-hit') {
        document.dispatchEvent(new CustomEvent('game:sword-hit', { detail: { amount: message.amount } }));
      } else if (message.type === 'snapshot' || message.type === 'player-state') {
        const incomingPlayers = message.type === 'player-state' ? [message.player] : message.players;
        if (!Array.isArray(incomingPlayers)) return;
        let rosterChanged = false;
        const mergedPlayers = [];
        for (const player of incomingPlayers) {
          if (!player || typeof player.id !== 'string') continue;
          if (players.has(player.id)) Object.assign(players.get(player.id), player);
          else if (typeof player.username === 'string') {
            players.set(player.id, player);
            rosterChanged = true;
          } else {
            if (!rosterRequestPending && connectionReady) {
              rosterRequestPending = true;
              joined.send({ type: 'request-roster' });
            }
            continue;
          }
          mergedPlayers.push(players.get(player.id));
        }
        if (rosterChanged) {
          renderPlayers();
          emitPlayerRoster();
        }
        document.dispatchEvent(new CustomEvent('game:player-snapshot', {
          detail: { players: mergedPlayers, localPlayerId: myConnectionId }
        }));
      } else if (message.type === 'session-replaced') {
        sessionTerminated = true;
        window.gameSessionTerminated = true;
        connectionReady = false;
        pendingChats.length = 0;
        clearTimeout(pendingChatTimer);
        failPendingChats('Session replaced before this message was delivered.');
        chatInput.disabled = true;
        sessionReplacedBanner.hidden = false;
        document.dispatchEvent(new Event('game:session-replaced'));
        joined.leave?.();
      }
    };
    joined.onreconnect = () => {
      if (socket !== joined || sessionTerminated) return;
      const queuedIds = new Set(pendingChats.map(chat => chat.clientMessageId));
      for (const [clientMessageId, pending] of pendingChatMessages) {
        if (!queuedIds.has(clientMessageId)) pendingChats.push({ text: pending.text, clientMessageId });
      }
      connectionReady = false;
      rosterRequestPending = false;
      lastSentState = null;
      window.gameServerSession = null;
      document.dispatchEvent(new Event('game:multiplayer-disconnected'));
      players.clear();
      renderPlayers();
      emitPlayerRoster();
      setConnectionStatus('Connection lost. Rejoining…', false, true);
      sendJoin();
    };
    joined.onclose = event => {
      if (socket !== joined) return;
      const queuedIds = new Set(pendingChats.map(chat => chat.clientMessageId));
      for (const [clientMessageId, pending] of pendingChatMessages) {
        if (!queuedIds.has(clientMessageId)) pendingChats.push({ text: pending.text, clientMessageId });
      }
      socket = null;
      clearInterval(socketHeartbeatTimer);
      socketHeartbeatTimer = 0;
      connectionReady = false;
      rosterRequestPending = false;
      window.gameMultiplayerReady = false;
      window.gameServerSession = null;
      players.clear();
      renderPlayers();
      emitPlayerRoster();
      document.dispatchEvent(new Event('game:multiplayer-disconnected'));
      clearTimeout(pendingChatTimer);
      if (!sessionTerminated && event?.code === 4002) {
        setConnectionStatus('Reconnecting…', false, true);
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connectChat, 500);
        return;
      }
      if (!sessionTerminated && event?.code >= 4000 && event.code < 5000) {
        if (event.code === 4003 && !guestPlayRequested) {
          guestEntry.hidden = false;
          setConnectionStatus();
          return;
        }
        failPendingChats(event.reason || 'Could not join this server.');
        pendingChats.length = 0;
        setConnectionStatus(event.reason || 'Could not join this server.', true, true);
      } else if (!sessionTerminated) {
        setConnectionStatus('Connection lost. Rejoining…', false, true);
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connectChat, 1000);
      }
    };
    sendJoin();
  } catch (error) {
    if (sessionTerminated || generation !== connectionGeneration) return;
    console.warn('Live chat unavailable', error);
    const failedSocket = socket;
    socket = null;
    connectionReady = false;
    window.gameMultiplayerReady = false;
    window.gameServerSession = null;
    try { failedSocket?.leave?.(); } catch { /* Retry with a fresh connection. */ }
    setConnectionStatus('Could not connect. Retrying…', false, true);
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connectChat, 2000);
  } finally {
    joiningRoom = false;
  }
}

window.addEventListener('pagehide', () => {
  if (host) window.parent.document.removeEventListener('keydown', handleParentFullscreenKeydown);
  lockedKeyboard?.unlock();
  connectionGeneration++;
  clearTimeout(pendingChatTimer);
  leaveCurrentSession();
});

loadUsername();
if (window.gameClientReady) connectChat();
else document.addEventListener('game:client-ready', connectChat, { once: true });
