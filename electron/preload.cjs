// The only desktop features the game page can use: Discord status, online rooms, monitor refresh rate, graphics cards, updates.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  setPresence: (p) => ipcRenderer.send('presence', p),
  displayHz: () => ipcRenderer.invoke('displayHz'),
  cards: () => ipcRenderer.invoke('cards'),
  host: (opts) => ipcRenderer.invoke('host', opts),
  stopHost: () => ipcRenderer.invoke('stopHost'),
  onUpdate: (f) => ipcRenderer.on('update', (_e, info) => f(info)),
  installUpdate: () => ipcRenderer.send('update')
});
