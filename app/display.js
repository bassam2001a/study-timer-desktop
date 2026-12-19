/* Study Timer — display window.
   Read only: it renders whatever the control panel (quick menu) sends. No controls here. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const SEG = { 0:'abcdef',1:'bc',2:'abdeg',3:'abcdg',4:'bcfg',5:'acdfg',6:'acdefg',7:'abc',8:'abcdefg',9:'abcdfg' };
  const SEG_LINES = {
    a:'11,9 49,9', f:'9,11 9,49', b:'51,11 51,49',
    g:'11,55 49,55', e:'9,61 9,99', c:'51,61 51,99', d:'11,101 49,101'
  };
  function segCharSVG(ch) {
    if (ch === ':') return '<svg class="seg colon" viewBox="0 0 26 110" aria-hidden="true"><circle class="dot" cx="13" cy="36" r="6.2"></circle><circle class="dot" cx="13" cy="74" r="6.2"></circle></svg>';
    if (ch === '.') return '<svg class="seg dotsep" viewBox="0 0 26 110" aria-hidden="true"><circle class="dot" cx="13" cy="96" r="6.2"></circle></svg>';
    if (!/[0-9]/.test(ch)) return '<svg class="seg" viewBox="0 0 60 110" aria-hidden="true"></svg>';
    const lines = Object.keys(SEG_LINES).map((k) => {
      const [x1,y1,x2,y2] = SEG_LINES[k].split(/[ ,]+/);
      return `<line class="sg" data-s="${k}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"></line>`;
    }).join('');
    return `<svg class="seg" viewBox="0 0 60 110" aria-hidden="true">${lines}</svg>`;
  }
  function renderSeg(el, text) {
    if (!el) return;
    const chars = String(text).split('');
    const key = chars.map((c) => (/[0-9]/.test(c) ? 'd' : c)).join('');
    if (el.dataset.key !== key) { el.innerHTML = chars.map(segCharSVG).join(''); el.dataset.key = key; }
    const nodes = el.children;
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i], node = nodes[i];
      if (!node) continue;
      if (/[0-9]/.test(c)) {
        const on = SEG[c];
        node.querySelectorAll('.sg').forEach((l) => l.classList.toggle('on', on.includes(l.dataset.s)));
      } else {
        node.querySelectorAll('.dot').forEach((d) => d.classList.add('on'));
      }
    }
  }

  const digits = $('digits'), ring = $('ring'), ringFill = $('ringFill'), exitFs = $('exitFs');
  const C = 2 * Math.PI * 108;

  function render(s) {
    if (!s) return;
    renderSeg(digits, s.text || '00:00');
    const showRing = s.mode === 'timer' && typeof s.progress === 'number';
    ring.classList.toggle('hidden', !showRing);
    if (showRing) ringFill.setAttribute('stroke-dashoffset', String(C * (1 - Math.max(0, Math.min(1, s.progress)))));
    document.body.classList.toggle('dim', !!s.paused);
  }

  function setFullscreen(on) {
    window.desktop.setFullscreen(on);
    exitFs.hidden = !on;
  }

  exitFs.addEventListener('click', (e) => { e.stopPropagation(); setFullscreen(false); });
  document.addEventListener('dblclick', () => setFullscreen(true));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setFullscreen(false);
    if (e.key === 'F11') setFullscreen(true);
  });

  window.desktop.onState(render);
  window.desktop.onFsState((on) => {
    exitFs.hidden = !on;
    document.body.classList.toggle('fs', !!on);
  });
  window.desktop.requestState();

  // fall back to a static display if the panel is closed
  render({ mode: 'timer', text: '25:00', progress: 1 });
})();
