/* quick menu */
const v = new URLSearchParams(location.search).get('v');
  if (v) document.getElementById('ver').textContent = 'v' + v;
  const send = (mode) => { window.desktop.openMode(mode); };
  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => send(b.dataset.mode)));
  document.getElementById('updates').addEventListener('click', () => { window.desktop.checkUpdates(); window.desktop.hideMenu(); });
  document.getElementById('quit').addEventListener('click', () => window.desktop.quit());
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.desktop.hideMenu(); });
