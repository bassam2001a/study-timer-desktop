const { contextBridge, ipcRenderer } = require('electron');

// Whitelisted bridge: only these calls and channels exist for the page.
contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  // control panel -> display window
  pushState: (state) => ipcRenderer.send('display-state', state),
  requestState: () => ipcRenderer.send('request-state'),
  onState: (cb) => ipcRenderer.on('display-state', (_e, s) => cb(s)),
  // window / app actions
  showMain: () => ipcRenderer.send('show-main'),
  showFullscreen: () => ipcRenderer.send('show-fullscreen'),
  onFsState: (cb) => ipcRenderer.on('fs-state', (_e, on) => cb(on)),
  openMode: (mode) => ipcRenderer.send('open-mode', mode),
  hideMenu: () => ipcRenderer.send('hide-menu'),
  resizeMenu: (height) => ipcRenderer.send('resize-menu', height),
  showMenu: () => ipcRenderer.send('show-menu'),
  quit: () => ipcRenderer.send('quit-app'),
  checkUpdates: () => ipcRenderer.send('check-updates'),
  setFullscreen: (on) => ipcRenderer.send('set-fullscreen', on),
  getUpdateState: () => ipcRenderer.invoke('get-update-state'),
  onUpdateStatus: (cb) => ipcRenderer.on('update-status', (_e, state) => cb(state)),
  onSwitchMode: (cb) => ipcRenderer.on('switch-mode', (_e, mode) => cb(mode)),
  onSetMode: (cb) => ipcRenderer.on('set-mode', (_e, mode) => cb(mode))
});
