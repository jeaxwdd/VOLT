// Updates: the site says which version is newest (https://jeaxtech.org/update/volt/latest.yml, written when the
// site is published). It downloads in the background, is checked against its SHA-512 and installs when the game closes.
const { app, ipcMain, shell } = require('electron');
const PAGE = 'https://jeaxtech.org/apps/volt';
const portable = !!process.env.PORTABLE_EXECUTABLE_FILE; // a portable exe cannot replace itself: only tell the player

let found = null, send = () => {};
function start(win) {
  send = () => { if (found && !win.isDestroyed()) win.webContents.send('update', found); };
  win.webContents.on('did-finish-load', send);
  if (!app.isPackaged) return;
  const { autoUpdater } = require('electron-updater');
  const ready = ({ version }) => { found = { version, portable }; send(); };
  autoUpdater.autoDownload = !portable;
  autoUpdater.disableDifferentialDownload = true; // the site sends whole files only
  autoUpdater.disableWebInstaller = true;
  autoUpdater.on(portable ? 'update-available' : 'update-downloaded', ready);
  autoUpdater.on('error', (e) => console.warn('update:', e.message)); // offline or site down: play on, next start tries again
  ipcMain.on('update', () => { if (portable) shell.openExternal(PAGE); else if (found) autoUpdater.quitAndInstall(false, true); });
  autoUpdater.checkForUpdates().catch(() => {});
}
module.exports = { start };
