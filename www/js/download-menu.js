const toggle = document.getElementById('site-overflow-toggle');
const menu = document.getElementById('site-overflow-menu');
if (toggle && menu) {
  const closeMenu = () => {
    menu.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
  };
  toggle.addEventListener('click', () => {
    const opening = menu.hidden;
    menu.hidden = !opening;
    toggle.setAttribute('aria-expanded', String(opening));
  });
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('.site-overflow')) closeMenu();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeMenu();
      toggle.focus();
    }
  });
  menu.querySelector('a').addEventListener('click', closeMenu);
}
