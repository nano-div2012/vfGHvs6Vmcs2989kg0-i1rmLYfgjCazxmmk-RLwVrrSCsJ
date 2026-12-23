const appHost = (() => {
  try {
    return window.parent !== window && window.parent.location.origin === window.location.origin
      ? window.parent.__woahsimHost
      : null;
  } catch { return null; }
})();

// The top-level app owns presence while its internal pages are in the route frame.
if (!appHost) {
  const path = location.pathname.split('/').pop();
  if (path !== 'game.html') {
    const getActivity = () => {
      const view = window.__woahsimHost?.view;
      if (view === 'game') return null;
      if (view === 'studio' || path === 'studio.html') return 'studio';
      return 'online';
    };
    const publish = async () => {
      const activity = getActivity();
      if (!activity || !window.websim?.getUser) return;
      try {
        const user = await window.websim.getUser();
        if (!user?.id || !user.username || user.username === 'anonymous') return;
        await fetch('/api/friend-presence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ activity }),
          keepalive: true
        });
      } catch { /* Presence expires automatically when this page closes. */ }
    };
    publish();
    setInterval(publish, 20000);
  }
}
