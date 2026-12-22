const { app, BrowserWindow, Tray, Menu, ipcMain, screen, dialog, session } = require('electron');
const path = require('path');

let mainWindow = null;
let menuWindow = null;
let tray = null;
let updater = null;
let updateState = { status: 'idle', version: null, message: '' };
let lastDisplayState = { mode: 'timer', text: '25:00', progress: 1, paused: true };

const MENU_W = 336;
const MENU_H = 436;
let menuHeight = MENU_H;
let ignoreMaximizeUntil = 0;     // guards the maximize -> full screen hop from looping

// Every window: no remote navigation, no pop-ups, no webviews, no new windows.
function hardenWindow(win) {
  const wc = win.webContents;
  wc.on('will-navigate', (e) => e.preventDefault());
  wc.on('will-attach-webview', (e) => e.preventDefault());
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-redirect', (e) => e.preventDefault());
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1120,
    height: 820,
    minWidth: 480,
    minHeight: 520,
    backgroundColor: '#0b0a09',
    show: false,
    autoHideMenuBar: true,
    title: 'Study Timer',
    icon: path.join(__dirname, 'app', 'icons', 'icon-512.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
      spellcheck: false
    }
  });
  hardenWindow(mainWindow);
  mainWindow.setMenuBarVisibility(false);
  const query = process.env.ST_FS ? { fs: '1' } : undefined;
  mainWindow.loadFile(path.join(__dirname, 'app', 'index.html'), query ? { query } : undefined);
  mainWindow.webContents.on('did-finish-load', () => {
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send('display-state', lastDisplayState);
  });
  mainWindow.on('enter-full-screen', () => {
    if (menuWindow && !menuWindow.isDestroyed()) menuWindow.hide();
    mainWindow.webContents.send('fs-state', true);
  });
  mainWindow.on('leave-full-screen', () => {
    ignoreMaximizeUntil = Date.now() + 1200;
    mainWindow.webContents.send('fs-state', false);
  });
  // minimizing the big screen brings the small widget back; the app keeps its taskbar button
  mainWindow.on('minimize', () => {
    if (mainWindow.isDestroyed()) return;
    mainWindow.hide();
    showQuickMenu();
  });
  // pressing the window's maximize button is a single step to full screen
  mainWindow.on('maximize', () => {
    if (Date.now() < ignoreMaximizeUntil) return;
    if (!mainWindow.isFullScreen()) mainWindow.setFullScreen(true);
  });
  mainWindow.once('ready-to-show', () => {
    if (process.env.ST_FS) { const b = screen.getPrimaryDisplay().bounds; mainWindow.setBounds(b); }
    mainWindow.show();
  });
  mainWindow.on('closed', () => { mainWindow = null; });
  // the X closes the app for good: panel, timer and tray icon go with it
  mainWindow.on('close', () => {
    app.isQuitting = true;
    if (menuWindow && !menuWindow.isDestroyed()) menuWindow.destroy();
    app.quit();
  });
}

function enterFullscreen() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const go = () => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isFullScreen()) mainWindow.setFullScreen(true);
  };
  if (mainWindow.webContents.isLoading()) mainWindow.webContents.once('did-finish-load', go);
  else go();
}

function openMain(mode) {
  if (!mainWindow) createMainWindow();
  if (menuWindow && !menuWindow.isDestroyed() && menuWindow.isVisible()) menuWindow.hide();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
  if (mode) mainWindow.webContents.send('switch-mode', mode);
  // one click: straight to a full screen display (the small widget steps aside while it is up)
  enterFullscreen();
}

// the small widget is the minimized state of the program
function enterMini() {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) mainWindow.hide();
  showQuickMenu();
}

function createQuickMenu() {
  const { workArea } = screen.getPrimaryDisplay();
  menuWindow = new BrowserWindow({
    width: MENU_W,
    height: MENU_H,
    x: workArea.x + workArea.width - MENU_W - 16,
    y: workArea.y + workArea.height - MENU_H - 16,
    frame: false,
    transparent: false,
    backgroundColor: '#12110f',
    resizable: false,
    movable: true,
    skipTaskbar: false,
    alwaysOnTop: true,
    show: false,
    hasShadow: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
      spellcheck: false,
      backgroundThrottling: false
    }
  });
  hardenWindow(menuWindow);
  menuWindow.loadFile(path.join(__dirname, 'menu.html'), { query: { v: app.getVersion() } });
  menuWindow.once('ready-to-show', () => menuWindow.show());
  menuWindow.on('closed', () => { menuWindow = null; });
  // closing the widget from the taskbar closes the program, same as the X on the display window
  menuWindow.on('close', () => { app.isQuitting = true; app.quit(); });
}

function showQuickMenu() {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isFullScreen()) return;
  if (!menuWindow || menuWindow.isDestroyed()) createQuickMenu();
  const { workArea } = screen.getPrimaryDisplay();
  menuWindow.setBounds({
    x: workArea.x + workArea.width - MENU_W - 16,
    y: workArea.y + workArea.height - menuHeight - 16,
    width: MENU_W,
    height: menuHeight
  });
  menuWindow.show();
  menuWindow.focus();
}

function showAbout() {
  const detail = [
    'Version ' + app.getVersion(),
    'Timer, stopwatch and alarm.',
    '',
    'Updates: https://bassam2001a.github.io/study-timer/updates/'
  ].join('\n');
  dialog.showMessageBox({
    type: 'info',
    title: 'About Study Timer',
    message: 'Study Timer ' + app.getVersion(),
    detail,
    buttons: ['Check for updates', 'Close'],
    defaultId: 0,
    cancelId: 1
  }).then((r) => { if (r.response === 0) checkForUpdates(true); });
}

function setMode(mode) {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
    mainWindow.webContents.send('switch-mode', mode);
    return;
  }
  if (!menuWindow) createQuickMenu();
  showQuickMenu();
  menuWindow.webContents.send('set-mode', mode);
}

function trayMenuTemplate() {
  return [
    { label: 'Timer', click: () => setMode('timer') },
    { label: 'Stopwatch', click: () => setMode('stopwatch') },
    { label: 'Alarm', click: () => setMode('alarm') },
    { type: 'separator' },
    { label: 'Show the small timer', click: () => enterMini() },
    { label: 'Show display window', click: () => openMain() },
    { label: 'Check for updates', click: () => checkForUpdates(true) },
    { label: 'About Study Timer ' + app.getVersion(), click: () => showAbout() },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } }
  ];
}

function createTray() {
  tray = new Tray(path.join(__dirname, 'app', 'icons', 'tray.png'));
  tray.setToolTip('Study Timer');
  tray.setContextMenu(Menu.buildFromTemplate(trayMenuTemplate()));
  tray.on('click', () => showQuickMenu());
}

function initUpdater() {
  try {
    updater = require('electron-updater').autoUpdater;
    const FEED = 'https://bassam2001a.github.io/study-timer/updates/';
    if (!FEED.startsWith('https://')) throw new Error('update feed must be https');
    updater.setFeedURL({ provider: 'generic', url: FEED });
    updater.autoDownload = true;
    updater.autoInstallOnAppQuit = true;
    updater.on('checking-for-update', () => setUpdate({ status: 'checking', message: 'Checking for updates…' }));
    updater.on('update-available', (info) => setUpdate({ status: 'available', version: info.version, message: `Version ${info.version} found — downloading…` }));
    updater.on('update-not-available', () => setUpdate({ status: 'current', message: 'You are on the latest version.' }));
    updater.on('download-progress', (p) => setUpdate({ status: 'downloading', message: `Downloading… ${Math.round(p.percent)}%` }));
    updater.on('update-downloaded', (info) => {
      setUpdate({ status: 'ready', version: info.version, message: `Version ${info.version} is ready to install.` });
      const choice = dialog.showMessageBoxSync({
        type: 'info',
        buttons: ['Restart now', 'Later'],
        defaultId: 0,
        cancelId: 1,
        title: 'Update ready',
        message: `Study Timer ${info.version} has been downloaded.`,
        detail: 'Restart the app to finish installing the update.'
      });
      if (choice === 0) { app.isQuitting = true; updater.quitAndInstall(); }
    });
    updater.on('error', (err) => setUpdate({ status: 'error', message: 'Update check failed: ' + (err && err.message ? err.message : 'unknown error') }));
  } catch (e) {
    updater = null;
  }
}

function setUpdate(patch) {
  updateState = Object.assign({}, updateState, patch);
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('update-status', updateState);
}

function checkForUpdates(manual) {
  if (!updater) {
    if (manual) dialog.showMessageBox({ type: 'info', message: 'Updates are not available in this build.' });
    return;
  }
  if (manual) setUpdate({ status: 'checking', message: 'Checking for updates…' });
  updater.checkForUpdates().catch((err) => {
    setUpdate({ status: 'error', message: 'Update check failed: ' + (err && err.message ? err.message : 'unknown error') });
  });
}

app.isQuitting = false;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow || mainWindow.isDestroyed()) { showQuickMenu(); return; }
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });
  app.whenReady().then(async () => {
    try { await session.defaultSession.clearCache(); } catch (e) {}
    // Only notifications are ever granted; camera, mic, geolocation, USB, etc. are denied.
    const allow = new Set(['notifications']);
    session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) => cb(allow.has(permission)));
    session.defaultSession.setPermissionCheckHandler((_wc, permission) => allow.has(permission));
    // No webview / remote content can open a new webContents with node access.
    app.on('web-contents-created', (_e, wc) => {
      wc.on('will-navigate', (e) => e.preventDefault());
      wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    });
    createTray();
    createQuickMenu();
    initUpdater();
    // the big display window is optional: it opens only when asked for
    setTimeout(() => { showQuickMenu(); checkForUpdates(false); }, 1200);
  });
  app.on('window-all-closed', (e) => { /* stay in tray */ });
  app.on('before-quit', () => {
    app.isQuitting = true;
    if (tray) { try { tray.destroy(); } catch (e) {} tray = null; }
  });
}

/* ---------------- ipc ---------------- */
ipcMain.on('open-mode', (_e, mode) => openMain(mode));
ipcMain.on('display-state', (_e, state) => {
  lastDisplayState = state || lastDisplayState;
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('display-state', lastDisplayState);
});
ipcMain.on('request-state', () => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('display-state', lastDisplayState);
});
ipcMain.on('show-main', () => openMain());
ipcMain.on('show-fullscreen', () => {
  openMain();
  if (!mainWindow) return;
  if (mainWindow.webContents.isLoading()) mainWindow.webContents.once('did-finish-load', () => mainWindow.setFullScreen(true));
  else mainWindow.setFullScreen(true);
});
ipcMain.on('set-fullscreen', (_e, on) => { if (mainWindow) mainWindow.setFullScreen(!!on); });
ipcMain.on('hide-menu', () => { if (menuWindow && !menuWindow.isDestroyed()) menuWindow.minimize(); });
ipcMain.on('resize-menu', (_e, height) => {
  if (!menuWindow || menuWindow.isDestroyed()) return;
  const h = Math.max(180, Math.min(700, Math.round(Number(height) || MENU_H)));
  menuHeight = h;
  const { workArea } = screen.getPrimaryDisplay();
  menuWindow.setBounds({
    x: workArea.x + workArea.width - MENU_W - 16,
    y: workArea.y + workArea.height - h - 16,
    width: MENU_W,
    height: h
  });
});
ipcMain.on('show-menu', () => showQuickMenu());
ipcMain.on('quit-app', () => { app.isQuitting = true; app.quit(); });
ipcMain.on('check-updates', () => checkForUpdates(true));
ipcMain.handle('get-update-state', () => updateState);
