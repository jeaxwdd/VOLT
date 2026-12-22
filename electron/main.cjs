// Desktop (.exe) wrapper: runs the same single-file build (dist/index.html)
// in its own window, without browser frame-rate / vsync limits.
const { app, BrowserWindow, Menu, shell, ipcMain, screen } = require('electron');
const path = require('path');
const os = require('os');
const gpu = require('./gpu.cjs');
const fs = require('fs');
const { randomUUID, randomInt } = require('crypto');
const discord = require('./discord.cjs');
const update = require('./update.cjs');
require('./music.cjs'); // the song Spotify plays, for the lyrics on the parkour courses

// The game was called AimLabs Pro until v2.9.0: keep using that folder, it holds the player's settings, records and coins
const before = path.join(app.getPath('appData'), 'AimLabs Pro');
if (app.isPackaged && !app.commandLine.hasSwitch('user-data-dir') && fs.existsSync(before)) app.setPath('userData', before);

// Let the in-game FPS cap decide the frame rate (240/360Hz monitors)
app.commandLine.appendSwitch('disable-frame-rate-limit');
app.commandLine.appendSwitch('disable-gpu-vsync');
// Laptops with two graphics cards: use the fast one
app.commandLine.appendSwitch('force_high_performance_gpu');
if (app.isPackaged) gpu.preferFastCard();
// Old cards and drivers: Chromium would refuse to use them and draw on the processor instead
app.commandLine.appendSwitch('ignore-gpu-blocklist');
// No usable card at all: draw on the processor rather than showing a black window
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
// Keep 3D available after the graphics driver restarted
app.commandLine.appendSwitch('disable-domain-blocking-for-3d-apis');
// Room codes: friends in the same house find each other by their local address
app.commandLine.appendSwitch('disable-features', 'WebRtcHideLocalIpsWithMdns');
// Gun/hit sounds work from the very first click
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

function createWindow() {
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    title: 'VOLT',
    backgroundColor: '#0a0c10',
    icon: path.join(__dirname, 'icon.png'),
    show: false,
    webPreferences: {
      backgroundThrottling: false,
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true
    }
  });

  Menu.setApplicationMenu(null);
  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });

  // F11 fullscreen (no menu bar means no built-in accelerator)
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });

  // Any external link opens in the user's browser, never inside the game
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  win.on('closed', () => app.quit()); // the hidden room window must not keep the game running
  update.start(win);
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

ipcMain.handle('displayHz', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  return win ? screen.getDisplayMatching(win.getBounds()).displayFrequency : 0;
});

ipcMain.handle('cards', gpu.cards);

ipcMain.on('presence', (_e, p) => discord.setPresence(p || {}));

// ---------- online room (server/server.mjs runs inside this process) ----------
let room = null, bridge = null;
async function closeRoom() {
  if (bridge && !bridge.isDestroyed()) bridge.destroy();
  bridge = null;
  await room?.close();
  room = null;
}
// Hidden window that connects friends who type the room code. Resolves to false when the internet is not reachable
async function openBridge(code, port) {
  const win = bridge = new BrowserWindow({
    show: false, webPreferences: { backgroundThrottling: false, contextIsolation: true, sandbox: true, partition: 'bridge' } // its own process
  });
  try {
    await win.loadFile(path.join(__dirname, '..', 'dist', 'bridge.html'), { hash: `code=${code}&port=${port}` });
    for (let i = 0; i < 90 && !win.isDestroyed(); i++) {
      const reached = await win.webContents.executeJavaScript('window.reached');
      if (reached !== undefined) return reached;
      await new Promise(r => setTimeout(r, 100));
    }
  } catch { /* closed meanwhile */ }
  return false;
}
const newCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('');
ipcMain.handle('host', async (_e, o = {}) => {
  const port = Math.floor(Number(o.port));
  if (!(port >= 1024 && port <= 65535)) return { error: 'The port must be between 1024 and 65535.' };
  await closeRoom();
  const key = randomUUID(); // proves to the server that this player opened the room
  try {
    const { startServer } = await import('../server/server.mjs');
    room = await startServer({
      port, name: o.name, password: o.password, maxPlayers: o.maxPlayers, hostKey: key,
      page: path.join(__dirname, '..', 'dist', 'index.html') // friends can also play in a browser
    });
    const code = newCode();
    if (await openBridge(code, room.port)) room.room.code = code;
    const ips = Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.')).map(i => `${i.address}:${room.port}`);
    return { port: room.port, key, code: room.room.code, ips };
  } catch (e) {
    return e.code === 'EADDRINUSE'
      ? { error: 'Port {0} is already in use. Pick another one.', args: [port] }
      : { error: 'Could not open the room: {0}', args: [e.message] };
  }
});
ipcMain.handle('stopHost', closeRoom);

app.whenReady().then(() => {
  discord.start();
  createWindow();
});
app.on('window-all-closed', () => app.quit());
