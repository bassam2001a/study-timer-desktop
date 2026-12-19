const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  openMode: (mode) => ipcRenderer.send('open-mode', mode),
  hideMenu: () => ipcRenderer.send('hide-menu'),
  showMenu: () => ipcRenderer.send('show-menu'),
  quit: () => ipcRenderer.send('quit-app'),
  checkUpdates: () => ipcRenderer.send('check-updates'),
  setFullscreen: (on) => ipcRenderer.send('set-fullscreen', on),
  getUpdateState: () => ipcRenderer.invoke('get-update-state'),
  onUpdateStatus: (cb) => ipcRenderer.on('update-status', (_e, state) => cb(state)),
  onSwitchMode: (cb) => ipcRenderer.on('switch-mode', (_e, mode) => cb(mode))
});
