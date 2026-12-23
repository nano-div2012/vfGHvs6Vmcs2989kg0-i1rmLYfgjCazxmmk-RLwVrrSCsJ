const isWebGLAvailable = () => {
  const probe = document.createElement('canvas');
  let context = null;
  try {
    context = probe.getContext('webgl2', { failIfMajorPerformanceCaveat: false })
      || probe.getContext('webgl', { failIfMajorPerformanceCaveat: false })
      || probe.getContext('experimental-webgl');
  } catch {}
  if (context) context.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(context);
};

const showStartupError = (message, title = 'Game could not start') => {
  document.getElementById('roblox-start-screen')?.remove();
  document.dispatchEvent(new CustomEvent('game:load-error', { detail: { title, message } }));
};

if (!isWebGLAvailable()) {
  showStartupError('This Android WebView does not provide WebGL. Enable hardware acceleration or use a newer WebView.', '3D graphics unavailable');
} else {
  import('../app.js').catch((error) => {
    console.error('Game startup failed:', error);
    showStartupError('Could not load 3D game files. Check internet access and reload.');
  });
}
