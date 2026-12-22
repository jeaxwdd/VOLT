// Coins and things you own. Play money: it is earned by playing and only buys looks.
// Saved on this PC; an online room gets a copy when you join and sends changes back.
import { settingsManager } from './SettingsManager.js';
import { ITEMS, START_COINS, cleanWallet } from '../../shared/casino.mjs';

const listeners = [];
// Everybody starts with 5000 coins; whoever played before that and has less is filled up, once
if (!settingsManager.get('start5000')) {
  settingsManager.set('start5000', true);
  const old = settingsManager.get('wallet');
  if (old) { const w = cleanWallet(old); settingsManager.set('wallet', { ...w, coins: Math.max(w.coins, START_COINS) }); }
}

export const wallet = () => cleanWallet(settingsManager.get('wallet'));
export const worn = (slot) => ITEMS[wallet().wear[slot]];
export const onWallet = (f) => listeners.push(f);
export function saveWallet(w) {
  settingsManager.set('wallet', cleanWallet(w));
  for (const f of listeners) f();
}
export function earn(n) { const w = wallet(); saveWallet({ ...w, coins: w.coins + Math.max(0, Math.floor(n) || 0) }); }
export const coins = (n) => Math.floor(n).toLocaleString('de-DE'); // 12.500
