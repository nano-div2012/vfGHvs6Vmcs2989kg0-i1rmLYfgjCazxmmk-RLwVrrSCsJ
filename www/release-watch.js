// Published assets report the current project version in a response header.
// Preview assets have no version header, so source signatures cover previews.
const releaseFiles = [
  './index.html', './game.html', './server.js', './app.js', './ui.js',
  './studio.js', './studio-runtime.js', './studio-blocks.js',
  './catalog-data.js', './avatar-appearance.js', './develop.js',
  './preview.js', './games.js', './home.js', './profile.html', './profile.js', './profile.css', './style.css',
  './studio.css', './develop.css', './preview.css', './home.css'
];
function loadedVersion() {
  const searches = [location.search];
  try {
    if (window.parent !== window && window.parent.location.origin === location.origin) searches.push(window.parent.location.search);
  } catch { /* A standalone game can still use the response header. */ }
  for (const search of searches) {
    const version = new URLSearchParams(search).get('v');
    if (/^\d+$/.test(version || '')) return version;
  }
  return null;
}
let baselineVersion = loadedVersion();
let baselineSource = null;
let checking = false;

async function releaseSignature() {
  const source = await Promise.all(releaseFiles.map(async path => {
    const response = await fetch(path, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Could not check ${path}`);
    return `${path}\0${await response.text()}`;
  }));
  const bytes = new TextEncoder().encode(source.join('\0'));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
}

async function checkRelease() {
  if (checking || window.gameUpdateRequired) return;
  checking = true;
  try {
    const response = await fetch(`./game.html?release-check=${Date.now()}`, { method: 'HEAD', cache: 'no-store' });
    if (!response.ok) throw new Error('Could not check the current release');
    const version = response.headers.get('x-websim-project-version');
    let changed = false;
    if (version) {
      changed = baselineVersion !== null && version !== baselineVersion;
      baselineVersion = version;
    } else {
      const signature = await releaseSignature();
      changed = baselineSource !== null && signature !== baselineSource;
      baselineSource = signature;
    }
    if (changed) {
      window.gameUpdateRequired = true;
      document.getElementById('update-freeze').hidden = false;
      document.dispatchEvent(new Event('game:update-required'));
    }
  } catch (error) {
    console.warn('Could not check for a new Woahsim release', error);
  } finally {
    checking = false;
  }
}

checkRelease();
setInterval(checkRelease, 45000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) checkRelease();
});
