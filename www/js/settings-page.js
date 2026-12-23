const account = (() => {
  try { return JSON.parse(localStorage.getItem('rbx-app-account') || 'null'); }
  catch { return null; }
})();
const nameInput = document.querySelector('#username');
const navName = document.querySelector('#nav-username');
const savedName = account?.username?.toUpperCase() === 'ROBLOX' ? 'ROBLOX' : account?.username;

if (savedName) {
  nameInput.value = savedName;
  navName.textContent = savedName;
} else if (window.websim?.getUser) {
  window.websim.getUser().then(user => {
    if (user?.username) {
      nameInput.value = user.username;
      navName.textContent = user.username;
    }
  }).catch(() => {});
}

let preferences = {};
try { preferences = JSON.parse(localStorage.getItem('rbx-settings') || '{}'); }
catch { preferences = {}; }
document.querySelector('#messages').value = preferences.messages || 'Everyone';
document.querySelector('#invites').value = preferences.invites || 'Everyone';

document.querySelector('#save-settings').addEventListener('click', () => {
  preferences = {
    messages: document.querySelector('#messages').value,
    invites: document.querySelector('#invites').value
  };
  localStorage.setItem('rbx-settings', JSON.stringify(preferences));
  document.querySelector('#save-message').textContent = 'Saved';
});
