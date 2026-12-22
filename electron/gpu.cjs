// Laptops with two graphics cards: Windows decides per program which one it gets, and a game it
// does not know often lands on the slow one in the processor. This is the same switch as
// Settings > Display > Graphics > High performance, set once. A choice the player made stays.
const { app } = require('electron');
const { execFileSync } = require('child_process');
const path = require('path');

const KEY = 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences';

// Before the app is ready, so that already this start gets the fast card
exports.preferFastCard = (exe = process.execPath) => {
  if (process.platform !== 'win32') return;
  const reg = (...args) => execFileSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe'), args, { stdio: 'ignore', windowsHide: true, timeout: 3000 });
  try { reg('query', KEY, '/v', exe); } catch {
    try { reg('add', KEY, '/v', exe, '/t', 'REG_SZ', '/d', 'GpuPreference=2;', '/f'); } catch { /* not allowed here: the game tells the player */ }
  }
};

// Names of all cards in this PC
exports.cards = async () => {
  try { return (await app.getGPUInfo('basic')).gpuDevice.map(d => d.deviceString || ''); } catch { return []; }
};
