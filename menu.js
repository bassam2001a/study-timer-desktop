/* Study Timer — control panel (the small always-on-top window).
   This window owns the engine: it runs the clock, plays the alert and drives the display window. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const STORE = 'st-v2';
  const pad = (n) => String(n).padStart(2, '0');

  /* ---------------- state ---------------- */
  const defaults = () => ({
    mode: 'timer',
    timer: { total: 25 * 60 * 1000, remaining: 25 * 60 * 1000, endsAt: 0, running: false },
    sw: { elapsed: 0, startedAt: 0, running: false },
    alarms: [],
    inputs: { h: 0, m: 25, s: 0 }
  });
  let st = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (raw && raw.timer) st = Object.assign(defaults(), raw);
  } catch {}
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(st)); } catch {} };

  /* ---------------- formatting ---------------- */
  const fmtTimer = (ms) => {
    const t = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };
  const fmtSW = (ms) => {
    const t = Math.max(0, Math.floor(ms));
    const h = Math.floor(t / 3600000), m = Math.floor((t % 3600000) / 60000),
          s = Math.floor((t % 60000) / 1000), cs = Math.floor((t % 1000) / 10);
    return (h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`) + '.' + pad(cs);
  };
  const clock = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

  /* ---------------- sound ---------------- */
  let ac = null, ringTimer = null, ringing = false;
  function ctx() {
    if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function beep(at, freq, dur, peak) {
    const a = ctx(), t0 = a.currentTime + at;
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(peak, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function playPattern() { beep(0, 880, 0.16, 0.28); beep(0.2, 1180, 0.16, 0.26); beep(0.4, 880, 0.2, 0.24); }
  function startRing() {
    if (ringing) return;
    ringing = true;
    try { playPattern(); } catch {}
    ringTimer = setInterval(() => { try { playPattern(); } catch {} }, 1400);
    $('stopBtn').hidden = false;
    document.body.classList.add('ringing');
  }
  function stopRing() {
    ringing = false;
    if (ringTimer) { clearInterval(ringTimer); ringTimer = null; }
    $('stopBtn').hidden = true;
    document.body.classList.remove('ringing');
  }
  function notify(title, body) {
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(title, { body, icon: 'app/icons/icon-192.png', silent: false });
      }
    } catch {}
  }

  /* ---------------- display window link ---------------- */
  function displayState() {
    if (st.mode === 'timer') {
      const rem = st.timer.running ? Math.max(0, st.timer.endsAt - Date.now()) : st.timer.remaining;
      const total = st.timer.total || 1;
      return { mode: 'timer', text: fmtTimer(rem), progress: Math.max(0, Math.min(1, rem / total)), paused: !st.timer.running };
    }
    if (st.mode === 'stopwatch') {
      const el = st.sw.running ? st.sw.elapsed + (Date.now() - st.sw.startedAt) : st.sw.elapsed;
      return { mode: 'stopwatch', text: fmtSW(el), paused: !st.sw.running };
    }
    return { mode: 'alarm', text: clock(), paused: true };
  }
  function push() { try { window.desktop.pushState(displayState()); } catch {} }

  /* ---------------- render ---------------- */
  function renderReadout() {
    const r = $('readout');
    const s = displayState();
    r.textContent = s.text;
    r.classList.toggle('paused', !!s.paused && st.mode !== 'alarm');
  }
  function fitWindow() {
    const h = st.mode === 'alarm' ? 336 : st.mode === 'stopwatch' ? 212 : 280;
    try { window.desktop.resizeMenu(h); } catch {}
  }
  function renderTabs() {
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('is-on', b.dataset.mode === st.mode));
    $('pane-timer').hidden = st.mode !== 'timer';
    $('pane-stopwatch').hidden = st.mode !== 'stopwatch';
    $('pane-alarm').hidden = st.mode !== 'alarm';
  }
  function renderButtons() {
    $('tStart').textContent = st.timer.running ? 'Pause' : 'Start';
    $('sStart').textContent = st.sw.running ? 'Pause' : 'Start';
  }
  function renderAlarms() {
    const ul = $('alarmList');
    ul.innerHTML = st.alarms.map((a) => `
      <li class="${a.on ? '' : 'off'}" data-id="${a.id}">
        <button class="sw ${a.on ? 'on' : ''}" data-act="toggle" aria-label="toggle"></button>
        <span class="t">${a.time}</span>
        <span class="n">${a.label ? escapeHtml(a.label) : ''}</span>
        <button class="del" data-act="del" aria-label="delete">✕</button>
      </li>`).join('');
  }
  const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

  /* ---------------- timer ---------------- */
  function inputsToMs() {
    const h = Math.max(0, Math.min(23, parseInt($('tH').value, 10) || 0));
    const m = Math.max(0, Math.min(59, parseInt($('tM').value, 10) || 0));
    const s = Math.max(0, Math.min(59, parseInt($('tS').value, 10) || 0));
    return (h * 3600 + m * 60 + s) * 1000;
  }
  function applyInputs() {
    const ms = inputsToMs();
    st.inputs = { h: parseInt($('tH').value, 10) || 0, m: parseInt($('tM').value, 10) || 0, s: parseInt($('tS').value, 10) || 0 };
    if (!st.timer.running) { st.timer.total = ms; st.timer.remaining = ms; }
    save(); renderReadout(); push();
  }
  function timerToggle() {
    if (st.timer.running) {
      st.timer.remaining = Math.max(0, st.timer.endsAt - Date.now());
      st.timer.running = false;
      st.timer.endsAt = 0;
      stopRing();
    } else {
      const ms = st.timer.remaining > 0 ? st.timer.remaining : (inputsToMs() || st.timer.total);
      if (ms <= 0) return;
      if (!st.timer.total || st.timer.remaining === st.timer.total) st.timer.total = ms;
      st.timer.remaining = ms;
      st.timer.endsAt = Date.now() + ms;
      st.timer.running = true;
      st.mode = 'timer';
      renderTabs();
      window.desktop.showMain();
      ctx();
    }
    save(); renderButtons(); renderReadout(); push();
  }
  function timerReset() {
    st.timer.running = false; st.timer.endsAt = 0;
    st.timer.total = inputsToMs();
    st.timer.remaining = st.timer.total;
    stopRing();
    save(); renderButtons(); renderReadout(); push();
  }

  /* ---------------- stopwatch ---------------- */
  function swToggle() {
    if (st.sw.running) {
      st.sw.elapsed += Date.now() - st.sw.startedAt;
      st.sw.running = false;
      st.sw.startedAt = 0;
    } else {
      st.sw.startedAt = Date.now();
      st.sw.running = true;
      st.mode = 'stopwatch';
      renderTabs();
      window.desktop.showMain();
    }
    save(); renderButtons(); renderReadout(); push();
  }
  function swReset() {
    st.sw = { elapsed: 0, startedAt: 0, running: false };
    save(); renderButtons(); renderReadout(); push();
  }

  /* ---------------- alarms ---------------- */
  let lastFired = '';
  function addAlarm() {
    const h = Math.max(0, Math.min(23, parseInt($('aH').value, 10) || 0));
    const m = Math.max(0, Math.min(59, parseInt($('aM').value, 10) || 0));
    st.alarms.push({ id: String(Date.now()), time: `${pad(h)}:${pad(m)}`, on: true, label: '' });
    save(); renderAlarms(); push();
  }
  function checkAlarms() {
    const now = new Date();
    const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const day = now.toDateString();
    st.alarms.forEach((a) => {
      if (!a.on || a.time !== hhmm) return;
      const key = day + a.time + a.id;
      if (lastFired === key) return;
      lastFired = key;
      startRing();
      notify('Alarm', a.label || a.time);
    });
  }

  /* ---------------- tick ---------------- */
  function tick() {
    if (st.timer.running) {
      const rem = st.timer.endsAt - Date.now();
      if (rem <= 0) {
        st.timer.running = false;
        st.timer.remaining = 0;
        st.timer.endsAt = 0;
        save(); renderButtons();
        startRing();
        notify('Timer finished', 'Your timer is done.');
      }
    }
    checkAlarms();
    renderReadout();
    push();
  }

  /* ---------------- wiring ---------------- */
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
    st.mode = b.dataset.mode; save(); renderTabs(); renderReadout(); fitWindow(); push();
  }));
  ['tH','tM','tS'].forEach((id) => $(id).addEventListener('input', applyInputs));
  $('tStart').addEventListener('click', timerToggle);
  $('tReset').addEventListener('click', timerReset);
  $('sStart').addEventListener('click', swToggle);
  $('sReset').addEventListener('click', swReset);
  $('aAdd').addEventListener('click', addAlarm);
  $('alarmList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const id = btn.closest('li').dataset.id;
    const a = st.alarms.find((x) => x.id === id); if (!a) return;
    if (btn.dataset.act === 'toggle') a.on = !a.on;
    if (btn.dataset.act === 'del') st.alarms = st.alarms.filter((x) => x.id !== id);
    save(); renderAlarms(); push();
  });
  $('stopBtn').addEventListener('click', () => { stopRing(); renderButtons(); });
  $('fsBtn').addEventListener('click', () => { window.desktop.showMain(); window.desktop.setFullscreen(true); });
  $('updBtn').addEventListener('click', () => window.desktop.checkUpdates());
  $('showBig').addEventListener('click', () => window.desktop.showMain());
  $('hideMenu').addEventListener('click', () => window.desktop.hideMenu());
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.desktop.hideMenu(); });

  window.desktop.onSetMode((mode) => { st.mode = mode; save(); renderTabs(); renderReadout(); fitWindow(); push(); });

  /* ---------------- boot ---------------- */
  const v = new URLSearchParams(location.search).get('v');
  if (v) $('ver').textContent = 'v' + v;
  $('tH').value = st.inputs.h; $('tM').value = st.inputs.m; $('tS').value = st.inputs.s;
  if (!st.timer.running && !(st.timer.remaining > 0)) {
    st.timer.total = inputsToMs();
    st.timer.remaining = st.timer.total;
  }
  renderTabs(); renderButtons(); renderAlarms(); renderReadout(); fitWindow(); push();
  setInterval(tick, 200);
})();
