// Which key does what. The game itself only knows the standard keys: a pressed key is turned into the
// standard one of whatever the player put on it. Every action always has exactly one key.
import { settingsManager } from './SettingsManager.js';

export const KEY_GROUPS = {
  Moving: { KeyW: 'Forward', KeyS: 'Backward', KeyA: 'Left', KeyD: 'Right', Space: 'Jump', ShiftLeft: 'Walk quietly' },
  Weapons: { Digit1: 'Main gun', Digit2: 'Pistol', Digit3: 'Knife', KeyQ: 'Last weapon', KeyR: 'Reload the gun', KeyG: 'Choose weapons', KeyV: 'Inspect weapon', KeyX: 'Hide the knife on courses' },
  Room: { KeyE: 'Press buttons, push, join in', KeyF: 'Watch others', KeyB: 'Back to the hall', KeyT: 'Restart the course', KeyH: 'Dance', Tab: 'Player list', Enter: 'Chat' },
  Other: { KeyM: 'Sound on or off', KeyC: 'Infinite ammo in drills', KeyL: 'Song lyrics on courses' }
};
const ALL = new Set(Object.values(KEY_GROUPS).flatMap(Object.keys));
const listeners = [];
export const onKeys = (f) => listeners.push(f);

const clean = (m) => { // from the save file: only known actions, no key twice
  const out = {};
  for (const id of ALL) if (typeof m?.[id] === 'string' && m[id] && m[id] !== 'Escape') out[id] = m[id];
  // An action that came with an update and whose key the player already uses gets the one that became free
  for (const id of ALL) if (!out[id] && Object.values(out).includes(id)) { const used = new Set([...ALL].map(k => out[k] || k)), free = [...ALL].find(k => !used.has(k)); if (free) out[id] = free; }
  const used = [...ALL].map(id => out[id] || id);
  return new Set(used).size === used.length ? out : {};
};
let moved = clean(settingsManager.get('keys'));
const save = (m) => { moved = Object.fromEntries(Object.entries(m).filter(([id, code]) => id !== code)); settingsManager.set('keys', moved); for (const f of listeners) f(); };

export const keyOf = (id) => moved[id] || id;
export const isMoved = (id) => !!moved[id];
export const anyMoved = () => Object.keys(moved).length > 0;
// The standard key for a pressed one; '' when its action was moved to another key
export function gameKey(code) {
  for (const id in moved) if (moved[id] === code) return id;
  return moved[code] ? '' : code;
}
// Puts an action on a key. If another action was there, the two change places; its name comes back
export function assign(id, code) {
  if (!ALL.has(id) || !code || code === 'Escape' || keyOf(id) === code) return '';
  const other = [...ALL].find(k => keyOf(k) === code);
  save({ ...moved, ...(other ? { [other]: keyOf(id) } : {}), [id]: code });
  return other || '';
}
export const resetKeys = () => save({});

// ---------- names ----------
let layout = null; // what is really printed on the keys of this keyboard
navigator.keyboard?.getLayoutMap?.().then(m => { layout = m; for (const f of listeners) f(); }).catch(() => {});
const NAMES = { ShiftLeft: 'Shift', ShiftRight: 'Shift 2', ControlLeft: 'Ctrl', ControlRight: 'Ctrl 2', AltLeft: 'Alt', AltRight: 'Alt Gr', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', CapsLock: 'Caps', Backspace: '⌫' };
export function keyName(code, t = (s) => s) {
  if (code === 'Space') return t('Space');
  if (code.startsWith('Mouse')) return t('Mouse {0}', code.slice(5));
  if (NAMES[code]) return NAMES[code];
  if (/^(Digit|Numpad)\d$/.test(code)) return (code[0] === 'N' ? 'Num ' : '') + code.at(-1);
  const real = layout?.get(code);
  return real && real.trim() ? real.toLocaleUpperCase(document.documentElement.lang || 'en') : code.replace(/^Key/, '');
}
// Help texts are written with the standard keys: puts in the ones of this player
export function keyed(text, t) {
  if (!anyMoved()) return text;
  const name = (id) => keyName(keyOf(id), t);
  return text.replace(/WASD/g, () => ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(name).join(' '))
    .replace(/(?<![\p{L}\p{N}])([A-Z0-9]|Space|Boşluk|Tab|Enter)(?![\p{L}\p{N}])/gu, (word) => {
      const id = /^[A-Z]$/.test(word) ? 'Key' + word : /^\d$/.test(word) ? 'Digit' + word : word === 'Boşluk' ? 'Space' : word;
      return ALL.has(id) && isMoved(id) ? name(id) : word;
    });
}
