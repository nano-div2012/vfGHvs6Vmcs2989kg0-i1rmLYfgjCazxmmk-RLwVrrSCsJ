if (!new URLSearchParams(location.search).has('studio')) {
  let session = null;
  let timer = null;
  const payload = (action, entry) => JSON.stringify({
    ...entry,
    ...(entry.guest ? { guest: true, guestId: entry.guestId, username: entry.username } : {}),
    action
  });
  const heartbeat = () => {
    if (!session || window.gameUpdateRequired) return;
    fetch('/api/game-presence', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: payload('join', session), keepalive: true
    }).catch(error => console.warn('Could not update game presence', error));
    if (!session.guest) fetch('/api/friend-presence', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activity: 'game', gameId: session.gameId, serverId: session.serverId, sessionId: session.sessionId }), keepalive: true
    }).catch(error => console.warn('Could not update friend presence', error));
  };
  const sendLeave = entry => {
    if (!entry) return;
    const body = new Blob([payload('leave', entry)], { type: 'application/json' });
    if (!navigator.sendBeacon?.('/api/game-presence', body)) {
      fetch('/api/game-presence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
    }
  };
  const stop = () => {
    clearInterval(timer);
    timer = null;
    sendLeave(session);
    if (session && !session.guest) fetch('/api/friend-presence', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activity: 'leave', sessionId: session.sessionId }), keepalive: true
    }).catch(() => {});
    session = null;
  };
  const start = entry => {
    if (!entry?.gameId || !Number.isInteger(entry.serverId) || !entry.sessionId) return;
    if (session && session.gameId === entry.gameId && session.serverId === entry.serverId && session.sessionId === entry.sessionId) return;
    stop();
    session = entry;
    try {
      const key = 'woahsim-recent-games';
      const previous = JSON.parse(localStorage.getItem(key) || '[]');
      const recent = Array.isArray(previous) ? previous.filter(id => typeof id === 'string' && id !== entry.gameId) : [];
      localStorage.setItem(key, JSON.stringify([entry.gameId, ...recent].slice(0, 12)));
    } catch (error) { console.warn('Could not save recently played game', error); }
    heartbeat();
    timer = setInterval(heartbeat, 15000);
  };
  document.addEventListener('game:server-joined', event => start(event.detail));
  document.addEventListener('game:multiplayer-disconnected', stop);
  document.addEventListener('game:session-replaced', stop);
  document.addEventListener('game:update-required', stop);
  document.addEventListener('visibilitychange', heartbeat);
  window.addEventListener('pagehide', stop, { once: true });
  if (!window.gameUpdateRequired && window.gameServerSession) start(window.gameServerSession);
}
