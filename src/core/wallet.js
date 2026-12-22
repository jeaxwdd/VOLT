// Coins and things you own. Play money: it is earned by playing and only buys looks.
// Saved on this PC; an online room gets a copy when you join and sends changes back.
import { settingsManager } from './SettingsManager.js';
import { ITEMS, cleanWallet } from '../../shared/casino.mjs';

const listeners = [];
export const wallet = () => cleanWallet(settingsManager.get('wallet'));
export const worn = (slot) => ITEMS[wallet().wear[slot]];
export const onWallet = (f) => listeners.push(f);
export function saveWallet(w) {
  settingsManager.set('wallet', cleanWallet(w));
  for (const f of listeners) f();
}
export function earn(n) { const w = wallet(); saveWallet({ ...w, coins: w.coins + Math.max(0, Math.floor(n) || 0) }); }
export const coins = (n) => Math.floor(n).toLocaleString('de-DE'); // 12.500
