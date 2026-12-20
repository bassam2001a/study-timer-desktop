/* Study Timer — display window.
   Read only: it renders whatever the control panel (quick menu) sends. No controls here. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const SEG = { 0:'abcdef',1:'bc',2:'abdeg',3:'abcdg',4:'bcfg',5:'acdfg',6:'acdefg',7:'abc',8:'abcdefg',9:'abcdfg' };
  const SEG_LINES = {
    a:[11,9,49,9], f:[9,11,9,49], b:[51,11,51,49],
    g:[11,55,49,55], e:[9,61,9,99], c:[51,61,51,99], d:[11,101,49,101]
  };
  const HORIZ = { a:1, g:1, d:1 };

  // Each segment is a group of three strokes: a darker side face, the silver face and a
  // thin top light. Only lit segments are drawn, so the number stands alone.
  function segCharSVG(ch) {
    if (ch === ':') return '<svg class="seg colon" viewBox="0 0 26 110" aria-hidden="true"><circle class="dot" cx="13" cy="36" r="6.4"></circle><circle class="dot" cx="13" cy="74" r="6.4"></circle></svg>';
    if (ch === '.') return '<svg class="seg dotsep" viewBox="0 0 26 110" aria-hidden="true"><circle class="dot" cx="13" cy="96" r="6.4"></circle></svg>';
    if (!/[0-9]/.test(ch)) return '<svg class="seg" viewBox="0 0 60 110" aria-hidden="true"></svg>';
    const groups = Object.keys(SEG_LINES).map((k) => {
      const [x1, y1, x2, y2] = SEG_LINES[k];
      const ox = HORIZ[k] ? 0 : -2.1, oy = HORIZ[k] ? -2.1 : 0;
      return `<g class="sg" data-s="${k}">` +
        `<line class="sh" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"></line>` +
        `<line class="fc" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"></line>` +
        `<line class="hl" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" transform="translate(${ox},${oy})"></line>` +
        `</g>`;
    }).join('');
    return `<svg class="seg" viewBox="0 0 60 110" aria-hidden="true">${groups}</svg>`;
  }
  function renderSeg(el, text) {
    if (!el) return false;
    const chars = String(text).split('');
    const key = chars.map((c) => (/[0-9]/.test(c) ? 'd' : c)).join('');
    let changed = false;
    if (el.dataset.key !== key) { el.innerHTML = chars.map(segCharSVG).join(''); el.dataset.key = key; el.dataset.text = String(text); changed = true; }
    const nodes = el.children;
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i], node = nodes[i];
      if (!node) continue;
      if (/[0-9]/.test(c)) {
        const on = SEG[c];
        node.querySelectorAll('.sg').forEach((g) => g.classList.toggle('on', on.includes(g.dataset.s)));
      } else {
        node.querySelectorAll('.dot').forEach((d) => d.classList.add('on'));
      }
    }
    return changed;
  }

  const digits = $('digits'), screenEl = $('screen'), exitFs = $('exitFs');
  // the preload bridge; a plain browser preview simply has no bridge
  const D = window.desktop || { setFullscreen() {}, onState() {}, onFsState() {}, requestState() {} };

  /* the number alone, as big as the window allows */
  const EM = { digit: 60 / 110, colon: 0.36, dot: 0.2 };
  function fit() {
    if (!digits || !screenEl) return;
    const text = digits.dataset.text || '00:00';
    let em = 0;
    for (const c of text) em += c === ':' ? EM.colon : c === '.' ? EM.dot : EM.digit;
    if (!em) return;
    const availW = Math.max(60, screenEl.clientWidth * 0.94);
    const availH = Math.max(60, screenEl.clientHeight * 0.8);
    const size = Math.max(20, Math.min(availW / em, availH));
    digits.style.fontSize = (Math.round(size * 10) / 10) + 'px';
  }

  function render(s) {
    if (!s) return;
    renderSeg(digits, s.text || '00:00');
    fit();
  }

  function setFullscreen(on) {
    D.setFullscreen(on);
    exitFs.hidden = !on;
  }

  /* the exit hint only shows while the mouse moves */
  let hintTimer = null;
  function flashHint() {
    if (exitFs.hidden) return;
    exitFs.classList.add('show');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => exitFs.classList.remove('show'), 2200);
  }
  window.addEventListener('mousemove', flashHint);

  exitFs.addEventListener('click', (e) => { e.stopPropagation(); setFullscreen(false); });
  document.addEventListener('dblclick', () => setFullscreen(true));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setFullscreen(false);
    if (e.key === 'F11') setFullscreen(true);
  });
  window.addEventListener('resize', () => { fit(); requestAnimationFrame(fit); });
  // the window changes size on every full screen hop: follow the box, not the event
  if (window.ResizeObserver) {
    try { new ResizeObserver(() => fit()).observe(screenEl); } catch (e) {}
  }

  D.onState(render);
  D.onFsState((on) => {
    exitFs.hidden = !on;
    document.body.classList.toggle('fs', !!on);
    if (on) flashHint();
    setTimeout(fit, 60);
    setTimeout(fit, 320);
  });
  D.requestState();

  // fall back to a static display if the panel is closed
  render({ mode: 'timer', text: '25:00' });
})();
