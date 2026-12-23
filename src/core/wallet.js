// Coins and things you own. Play money: it is earned by playing and only buys looks.
// Saved on this PC; an online room gets a copy when you join and sends changes back.
import { settingsManager } from './SettingsManager.js';
import { ITEMS, START_COINS, cleanWallet, gainXp } from '../../shared/casino.mjs';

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
// Gives back what a new level paid on top. A present is no achievement: xp = false
export function earn(n, xp = true) {
  const w = wallet();
  n = Math.max(0, Math.floor(n) || 0);
  w.coins += n;
  const up = xp ? gainXp(w, n) : 0;
  saveWallet(w);
  return up;
}
export const coins = (n) => Math.floor(n).toLocaleString('de-DE'); // 12.500
