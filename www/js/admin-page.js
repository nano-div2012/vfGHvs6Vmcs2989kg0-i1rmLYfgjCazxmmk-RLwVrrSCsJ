const root = document.querySelector('#admin-content');
const session = localStorage.getItem('rbx-app-session');
if (!session) {
  root.innerHTML = '<div class="access-state"><h1>Sign in required</h1><p>Log in to the ROBLOX account to open this panel.</p><a href="index.html?flow=login&next=admin.html">Log in</a></div>';
} else {
  fetch('/api/admin/summary', { headers: { 'x-app-session': session } })
    .then(async response => {
      const data = await response.json();
      if (!response.ok) throw Object.assign(new Error(data.error || 'Access denied.'), { status: response.status });
      return data;
    })
    .then(data => {
      const games = data.games || [];
      const username = String(data.username).toUpperCase() === 'ROBLOX' ? 'ROBLOX' : data.username;
      root.innerHTML = `<div class="panel-head"><h1>Admin Panel</h1><span>Signed in as ${escapeHTML(username)}</span></div><h2 class="games-heading">Published games</h2><div class="games-list">${games.length ? games.map(game => `<div class="game-row"><div><strong>${escapeHTML(game.name)}</strong><small>By ${escapeHTML(game.username)} · Updated ${new Date(game.updated_at).toLocaleDateString()}</small></div><a href="game.html?id=${encodeURIComponent(game.id)}">View game →</a></div>`).join('') : '<div class="loading">No published games yet.</div>'}</div>`;
    })
    .catch(error => {
      root.innerHTML = `<div class="access-state"><h1>Admin access only</h1><p>${escapeHTML(error.message)}</p>${error.status === 401 ? '<a href="index.html?flow=login&next=admin.html">Log in</a>' : '<a href="roblox-homepage-2016.html">Return home</a>'}</div>`;
    });
}

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
