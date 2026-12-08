// Glass Pomodoro: the Mac app shell.
// It loads the same web/index.html that runs in the browser and adds what a
// web page can't do: Apple Music control, menu bar timer, global shortcut,
// notifications and keeping the Mac awake.

const { app, BrowserWindow, ipcMain, Menu, Tray, nativeImage, Notification, globalShortcut, powerSaveBlocker, shell } = require('electron');
const path = require('path');
const music = require('./music');

let win = null;
let tray = null;
let awakeId = null;
let quitting = false;

const send = (channel, ...args) => { if (win && !win.isDestroyed()) win.webContents.send(channel, ...args); };
const action = (name) => () => send('action', name);

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    title: 'Glass Pomodoro',
    backgroundColor: '#140a1c',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 20, y: 20 },
    fullscreenable: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false
    }
  });

  win.loadFile(path.join(__dirname, '..', 'web', 'index.html'));
  win.once('ready-to-show', () => win.show());

  // Links open in the normal browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) { e.preventDefault(); if (url.startsWith('https://')) shell.openExternal(url); }
  });

  // Closing the window keeps the timer running in the menu bar. Cmd+Q quits.
  win.on('close', (e) => {
    if (!quitting && process.platform === 'darwin') { e.preventDefault(); win.hide(); }
  });
}

function showWindow() {
  if (!win) return;
  win.show();
  win.focus();
}

function buildAppMenu() {
  const template = [
    { role: 'appMenu' },
    {
      label: 'Timer',
      submenu: [
        { label: 'Start or Pause Timer', accelerator: 'CmdOrCtrl+P', click: action('toggle') },
        { label: 'Skip to Next', accelerator: 'CmdOrCtrl+Shift+N', click: action('skip') },
        { label: 'Reset Cycle', accelerator: 'CmdOrCtrl+Shift+Backspace', click: action('reset') },
        { type: 'separator' },
        { label: 'Timer Settings…', accelerator: 'CmdOrCtrl+,', click: action('settings') }
      ]
    },
    { role: 'editMenu' },
    {
      label: 'Playback',
      submenu: [
        { label: 'Play or Pause', click: action('playpause') },
        { label: 'Next Song', accelerator: 'CmdOrCtrl+Right', click: action('next') },
        { label: 'Previous Song', accelerator: 'CmdOrCtrl+Left', click: action('prev') },
        { type: 'separator' },
        { label: 'Volume Up', accelerator: 'CmdOrCtrl+Up', click: action('volUp') },
        { label: 'Volume Down', accelerator: 'CmdOrCtrl+Down', click: action('volDown') }
      ]
    },
    { label: 'View', submenu: [{ role: 'togglefullscreen' }, { type: 'separator' }, { role: 'reload' }, { role: 'toggleDevTools' }] },
    { role: 'windowMenu' },
    {
      role: 'help',
      submenu: [{ label: 'Glass Pomodoro on GitHub', click: () => shell.openExternal('https://github.com/KeshavPeri/glass-pomodoro') }]
    }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'assets', 'trayTemplate.png'));
  icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip('Glass Pomodoro');
  updateTray({ title: '', tooltip: 'Glass Pomodoro', header: 'Focus · session 1 of 4', running: false });
}

function updateTray(s) {
  if (!tray) return;
  tray.setTitle(String(s.title || ''), { fontType: 'monospacedDigit' });
  tray.setToolTip(String(s.tooltip || 'Glass Pomodoro'));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: String(s.header || ''), enabled: false },
    { type: 'separator' },
    { label: s.running ? 'Pause Timer' : 'Start Timer', click: action('toggle') },
    { label: 'Skip to Next', click: action('skip') },
    { label: 'Reset Cycle', click: action('reset') },
    { type: 'separator' },
    { label: 'Show Window', click: showWindow },
    { label: 'Quit Glass Pomodoro', click: () => app.quit() }
  ]));
}

function setAwake(on) {
  if (on && awakeId === null) awakeId = powerSaveBlocker.start('prevent-display-sleep');
  else if (!on && awakeId !== null) { powerSaveBlocker.stop(awakeId); awakeId = null; }
}

ipcMain.on('ready', () => music.start((state) => send('music:state', state)));
ipcMain.handle('music:cmd', (_e, cmd, arg) => music.command(cmd, arg));
ipcMain.handle('music:artwork', (_e, meta) => music.artwork(meta || {}));
ipcMain.on('awake', (_e, on) => setAwake(!!on));
ipcMain.on('tray', (_e, s) => updateTray(s || {}));
ipcMain.on('notify', (_e, body) => {
  if (Notification.isSupported()) new Notification({ title: 'Glass Pomodoro', body: String(body), silent: true }).show();
});
ipcMain.on('open-automation-settings', () => {
  shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Automation');
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', showWindow);

  app.whenReady().then(() => {
    buildAppMenu();
    createWindow();
    createTray();
    globalShortcut.register('Alt+Shift+P', action('toggle'));
  });

  app.on('activate', showWindow);
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); setAwake(false); music.stop(); });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
