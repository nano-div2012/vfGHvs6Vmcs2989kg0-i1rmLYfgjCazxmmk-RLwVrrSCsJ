// Device feature panel: camera photo, camera video, microphone recording,
// file manager access, and push-style notifications. Exercises the real
// browser APIs so a WebView/APK wrapper actually prompts for these
// permissions instead of declaring them with nothing behind them.

const $ = (id) => document.getElementById(id);

function initPhotoCapture() {
  const input = $('device-photo-input');
  const preview = $('device-photo-preview');
  if (!input || !preview) return;
  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    if (!file) return;
    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
    try { localStorage.setItem('catsblox-avatar-photo', preview.src); } catch {}
  });
}

function initVideoCapture() {
  const input = $('device-video-input');
  const preview = $('device-video-preview');
  if (!input || !preview) return;
  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    if (!file) return;
    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
  });
}

function initFilePicker() {
  const input = $('device-file-input');
  const status = $('device-file-status');
  if (!input || !status) return;
  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    status.textContent = file ? `Selected: ${file.name} (${Math.round(file.size / 1024)} KB)` : '';
  });
}

function initVoiceRecorder() {
  const button = $('device-audio-record');
  const preview = $('device-audio-preview');
  const status = $('device-audio-status');
  if (!button || !preview || !status) return;

  let recorder = null;
  let chunks = [];
  let recording = false;

  button.addEventListener('click', async () => {
    if (recording) {
      recorder.stop();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      status.textContent = 'Microphone is not available in this browser.';
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks = [];
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (event) => { if (event.data.size > 0) chunks.push(event.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunks, { type: 'audio/webm' });
        preview.src = URL.createObjectURL(blob);
        preview.hidden = false;
        recording = false;
        button.textContent = 'Start recording';
        status.textContent = 'Voice note recorded.';
      };
      recorder.start();
      recording = true;
      button.textContent = 'Stop recording';
      status.textContent = 'Recording…';
    } catch (error) {
      status.textContent = 'Microphone access was denied.';
    }
  });
}

function initNotifications() {
  const button = $('device-notify-enable');
  const status = $('device-notify-status');
  if (!button || !status) return;

  const reflect = () => {
    if (!('Notification' in window)) { status.textContent = 'Notifications are not supported here.'; return; }
    if (Notification.permission === 'granted') status.textContent = 'Notifications are on.';
    else if (Notification.permission === 'denied') status.textContent = 'Notifications were blocked.';
    else status.textContent = '';
  };

  button.addEventListener('click', async () => {
    if (!('Notification' in window)) return;
    const permission = await Notification.requestPermission();
    reflect();
    if (permission === 'granted') {
      new Notification('CatsBlox', { body: 'Notifications are enabled.' });
    }
  });

  reflect();
}

initPhotoCapture();
initVideoCapture();
initFilePicker();
initVoiceRecorder();
initNotifications();
