(async function () {
  function esc(v) { return String(v || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  try {
    const response = await fetch('/api/games/published');
    if (!response.ok) return;
    const { games = [] } = await response.json();
    const page = document.body.dataset.internalPageName;
    if (page === 'Games' && games.length) {
      const container = document.querySelector('#GamesListsContainer');
      if (!container) return;
      const block = document.createElement('section');
      block.className = 'games-list-container studio-published-games';
      block.innerHTML = `<div class="container-header"><h3>Community Creations</h3></div><div class="games-list"><ul class="hlist games game-cards game-cards-grid">${games.map(game => `<li class="list-item game-card"><div class="game-card-container"><a class="game-card-link" href="game.html?id=${encodeURIComponent(game.id)}"><div class="game-card-thumb-container"><img class="game-card-thumb" src="images/Thumbnails/place_western.png" alt="${esc(game.name)}"></div><div class="text-overflow game-card-name">${esc(game.name)}</div><div class="game-card-name-secondary">By ${esc(game.username)}</div></a></div></li>`).join('')}</ul></div>`;
      container.append(block);
    }
    if (page === 'GameDetail') {
      const id = new URLSearchParams(location.search).get('id');
      const game = games.find(item => item.id === id);
      if (!game) return;
      document.title = `${game.name} - ROBLOX`;
      document.querySelector('#gd-title').textContent = game.name;
      document.querySelector('#gd-creator').textContent = game.username;
      document.querySelector('#gd-creator').href = `friends.html?q=${encodeURIComponent(game.username)}`;
      document.querySelector('#gd-desc').textContent = game.description || 'A game made with Classic Studio.';
      document.querySelector('#gd-stat-playing').textContent = '0';
      document.querySelector('#gd-stat-visits').textContent = '0';
      document.querySelector('#gd-stat-created').textContent = new Date(game.updated_at).toLocaleDateString();
      document.querySelector('#gd-stat-updated').textContent = new Date(game.updated_at).toLocaleDateString();
      document.querySelector('#gd-stat-maxplayers').textContent = '12';
      document.querySelector('#gd-stat-genre').textContent = 'Building';
      const inner = document.querySelector('#gd-carousel-inner');
      inner.innerHTML = `<div class="item active"><span><img class="carousel-thumb" src="images/Thumbnails/place_western.png" alt="${esc(game.name)}"></span></div>`;
      document.querySelector('#MultiplayerVisitButton').onclick = event => {
        event.preventDefault();
        const url = `client.html?id=${encodeURIComponent(game.id)}`;
        location.href = url;
      };
    }
  } catch (error) { console.warn('Studio games could not be loaded.', error); }
})();
