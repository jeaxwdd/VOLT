// Language support. The English text is the key, so a missing translation simply
// stays English. t('{0} joined', name) fills in {0}, {1}...
import { settingsManager } from './SettingsManager.js';
import { TR } from './tr.js';

export const missing = new Set(); // texts without a Turkish version, read by the UI test
const listeners = [];
const nodes = [];

export const lang = () => settingsManager.get('language') || (navigator.language?.startsWith('tr') ? 'tr' : 'en');

export function t(text, ...args) {
  let out = text;
  if (text && lang() === 'tr') {
    if (Object.hasOwn(TR, text)) out = TR[text];
    else missing.add(text);
  }
  return args.length ? String(out).replace(/\{(\d)\}/g, (_, i) => args[i] ?? '') : out;
}

// Remembers every translatable text of index.html. Call once, before any script fills the page.
export function scanPage() {
  const clean = (s) => s.replace(/\s+/g, ' ').trim();
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode, key = clean(n.data);
    if (!/[a-z]{2}/i.test(key) || n.parentElement.closest('script, style')) continue;
    const [before] = n.data.match(/^\s*/), [after] = n.data.match(/\s*$/);
    nodes.push({ key, set: (s) => { n.data = before + s + after; } });
  }
  for (const attr of ['title', 'placeholder', 'aria-label']) {
    for (const e of document.querySelectorAll(`[${attr}]`)) nodes.push({ key: clean(e.getAttribute(attr)), set: (s) => e.setAttribute(attr, s) });
  }
}

export function applyLanguage() {
  document.documentElement.lang = lang(); // also makes CSS uppercase turn i into İ
  for (const n of nodes) n.set(t(n.key));
  for (const f of listeners) f();
}

export const onLanguage = (f) => listeners.push(f);
export function setLanguage(id) {
  settingsManager.set('language', id);
  applyLanguage();
}
