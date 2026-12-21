// The only desktop features the game page can use: Discord status, online rooms, monitor refresh rate.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  setPresence: (p) => ipcRenderer.send('presence', p),
  displayHz: () => ipcRenderer.invoke('displayHz'),
  host: (opts) => ipcRenderer.invoke('host', opts),
  stopHost: () => ipcRenderer.invoke('stopHost')
});
