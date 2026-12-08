// The only bridge between the page and the Mac. The page sees window.glass
// and nothing else from Node or Electron.

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('glass', {
  ready: () => ipcRenderer.send('ready'),
  onMusic: (cb) => ipcRenderer.on('music:state', (_e, state) => cb(state)),
  onAction: (cb) => ipcRenderer.on('action', (_e, name) => cb(name)),
  music: (cmd, arg) => ipcRenderer.invoke('music:cmd', cmd, arg),
  artwork: (meta) => ipcRenderer.invoke('music:artwork', meta),
  setAwake: (on) => ipcRenderer.send('awake', !!on),
  setTray: (state) => ipcRenderer.send('tray', state),
  notify: (body) => ipcRenderer.send('notify', String(body)),
  openAutomationSettings: () => ipcRenderer.send('open-automation-settings')
});
