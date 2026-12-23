const screens = [...document.querySelectorAll('.screen')];
const authParams = new URLSearchParams(location.search);
const showScreen = (id) => {
  screens.forEach((screen) => {
    const active = screen.id === id;
    screen.hidden = !active;
    screen.classList.toggle('is-active', active);
  });
  const message = document.querySelector(`#${id} .form-message`);
  if (message) message.textContent = '';
};

document.addEventListener('click', (event) => {
  const switchButton = event.target.closest('[data-show]');
  if (switchButton) {
    showScreen(switchButton.dataset.show);
    return;
  }
  const notice = event.target.closest('[data-notice]');
  if (notice) {
    event.preventDefault();
    const activeMessage = document.querySelector('.screen:not([hidden]) .form-message');
    if (activeMessage) activeMessage.textContent = notice.dataset.notice;
  }
});

document.querySelectorAll('[data-demo-form]').forEach((form) => {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const message = form.querySelector('.form-message');
    const button = form.querySelector('[type="submit"]');
    const body = Object.fromEntries(new FormData(form).entries());
    button.disabled = true;
    message.textContent = 'Please wait…';
    try {
      const response = await fetch(`/api/account/${form.dataset.demoForm}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Something went wrong.');
      localStorage.setItem('rbx-app-session', result.token);
      localStorage.setItem('rbx-app-account', JSON.stringify(result.account));
      const next = authParams.get('next');
      const safeNext = next && (/^client\.html\?id=[\w-]+$/.test(next) || ['games.html', 'studio.html', 'admin.html'].includes(next)) ? next : 'games.html';
      window.location.href = safeNext;
    } catch (error) {
      message.textContent = error.message || 'Could not connect. Try again.';
    } finally {
      button.disabled = false;
    }
  });
});

if (authParams.get('flow') === 'join') showScreen('login');
if (authParams.get('logout') === '1') {
  const token = localStorage.getItem('rbx-app-session');
  localStorage.removeItem('rbx-app-session');
  localStorage.removeItem('rbx-app-account');
  if (token) fetch('/api/account/logout', { method: 'POST', headers: { 'x-app-session': token } }).finally(() => location.replace('index.html'));
  else location.replace('index.html');
} else {
  const token = localStorage.getItem('rbx-app-session');
  if (token) {
    const next = authParams.get('next');
    const destination = next && (/^client\.html\?id=[\w-]+$/.test(next) || ['games.html', 'studio.html', 'admin.html'].includes(next)) ? next : 'games.html';
    fetch('/api/account/me', { headers: { 'x-app-session': token } })
      .then(async (response) => {
        if (response.ok) {
          localStorage.setItem('rbx-app-account', JSON.stringify((await response.json()).account));
          location.replace(destination);
        } else if (response.status === 401) {
          localStorage.removeItem('rbx-app-session');
          localStorage.removeItem('rbx-app-account');
        }
      })
      .catch(() => {});
  }
}
