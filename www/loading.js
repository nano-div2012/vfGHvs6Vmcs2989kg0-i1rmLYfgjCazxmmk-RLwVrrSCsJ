const loadingScreen = document.getElementById('game-loading-screen');
const titleElement = document.getElementById('loading-game-title');
const publisherElement = document.getElementById('loading-publisher');
const gameIconElement = document.getElementById('loading-game-icon');
const startScreen = document.getElementById('roblox-start-screen');
const gameTitle = document.querySelector('meta[name="game-title"]')?.content?.trim() || document.title;
const publisherOverride = document.querySelector('meta[name="game-publisher"]')?.content?.trim();
const iconOverride = document.querySelector('meta[name="game-icon"]')?.content?.trim();
let dynamicPublisher = '';
let gameReady = Boolean(window.gameReady);
let fading = false;
let startScreenFinished = false;
let customLoaderStartedAt = 0;
let loadingComplete = false;
const retryButton = document.getElementById('loading-retry');
const minimumLoaderTime = 10000;

titleElement.textContent = gameTitle;
document.addEventListener('game:metadata', event => {
  titleElement.textContent = event.detail.name;
  dynamicPublisher = event.detail.publisher;
  publisherElement.textContent = `By ${dynamicPublisher}`;
  if (event.detail.icon) gameIconElement.src = event.detail.icon;
});

function fadeWhenReady() {
  if (!gameReady || !startScreenFinished || fading) return;
  const remaining = minimumLoaderTime - (performance.now() - customLoaderStartedAt);
  if (remaining > 0) {
    setTimeout(fadeWhenReady, remaining);
    return;
  }
  fading = true;
  clearTimeout(slowLoadTimer);
  const finishLoading = () => {
    if (loadingComplete) return;
    loadingComplete = true;
    loadingScreen.remove();
    window.gameLoadingComplete = true;
    document.dispatchEvent(new Event('game:loading-complete'));
  };
  requestAnimationFrame(() => {
    loadingScreen.classList.add('is-fading');
    loadingScreen.addEventListener('transitionend', event => {
      if (event.propertyName !== 'opacity') return;
      finishLoading();
    }, { once: true });
    setTimeout(finishLoading, 800);
  });
}

document.addEventListener('game:ready', () => {
  gameReady = true;
  fadeWhenReady();
}, { once: true });

document.addEventListener('game:load-error', event => {
  const message = String(event.detail?.message || 'Game could not start. Check your connection and try again.');
  titleElement.textContent = event.detail?.title || (message === 'This game is currently inaccessible.' ? message : 'Game could not start');
  publisherElement.textContent = message;
  retryButton.hidden = false;
});

if (iconOverride) gameIconElement.src = iconOverride;
setTimeout(() => {
  customLoaderStartedAt = performance.now();
  startScreenFinished = true;
  startScreen.classList.add('is-fading');
  startScreen.addEventListener('transitionend', event => {
    if (event.propertyName === 'opacity') startScreen.remove();
  }, { once: true });
  fadeWhenReady();
}, 4000);

const slowLoadTimer = setTimeout(() => {
  if (!gameReady) {
    retryButton.hidden = false;
  }
}, 20000);
retryButton.addEventListener('click', () => window.location.reload());

const host = (() => {
  try {
    return window.parent !== window && window.parent.location.origin === window.location.origin
      ? window.parent.__woahsimHost
      : null;
  } catch { return null; }
})();

async function loadPublisher() {
  let publisher = publisherOverride || host?.publisher;
  if (!publisher) {
    try {
      const platform = host?.websim || window.websim;
      const creator = await platform?.getCreator();
      publisher = creator?.username || '';
    } catch (error) {
      console.warn('Could not load game publisher', error);
    }
  }
  publisherElement.textContent = `By ${dynamicPublisher || publisher || 'Unknown Publisher'}`;
}

loadPublisher();
