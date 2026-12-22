// Settings > Keys: press a row, press the new key.
import { KEY_GROUPS, keyOf, isMoved, anyMoved, assign, resetKeys, keyName, onKeys } from '../core/keys.js';
import { t, onLanguage } from '../core/i18n.js';

export function setupKeysPage(root) {
  const labels = Object.assign({}, ...Object.values(KEY_GROUPS));
  let waiting = '', note = '';

  const draw = () => {
    root.innerHTML = `<div class="keys-head"><p class="helper-text" role="status">${note || t('Press a row, then the new key. Side buttons of the mouse work too. Esc cancels.')}</p>
      <button type="button" class="btn-secondary" data-all ${anyMoved() ? '' : 'disabled'}>${t('All back to standard')}</button></div>
      <div class="settings-layout">${Object.entries(KEY_GROUPS).map(([group, list]) => `<div class="settings-card"><h3 class="card-title">${t(group)}</h3>${Object.entries(list).map(([id, label]) => `
        <div class="key-row"><button type="button" class="key-set ${waiting === id ? 'waiting' : ''} ${isMoved(id) ? 'moved' : ''}" data-key="${id}"><span>${t(label)}</span><kbd>${waiting === id ? t('Press a key…') : ''}</kbd></button>
        <button type="button" class="key-back" data-back="${id}" title="${t('Back to standard: {0}', keyName(id, t))}" aria-label="${t('Back to standard: {0}', keyName(id, t))}" ${isMoved(id) ? '' : 'disabled'}>↺</button></div>`).join('')}</div>`).join('')}</div>`;
    root.querySelectorAll('.key-set:not(.waiting)').forEach(b => { b.lastElementChild.textContent = keyName(keyOf(b.dataset.key), t); }); // may be a character like <
    if (waiting) root.querySelector('.waiting').focus();
  };
  const put = (id, code) => {
    const other = assign(id, code);
    note = other ? t('{0} and {1} changed places', t(labels[id]), t(labels[other])) : '';
    draw();
  };
  const take = (code) => { const id = waiting; waiting = ''; if (code !== 'Escape') put(id, code); else draw(); };

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    note = '';
    if ('all' in b.dataset) { waiting = ''; resetKeys(); draw(); }
    else if (b.dataset.back) { waiting = ''; put(b.dataset.back, b.dataset.back); }
    else { waiting = waiting === b.dataset.key ? '' : b.dataset.key; draw(); }
  });
  // Before anything else in the game hears it
  window.addEventListener('keydown', (e) => {
    if (!waiting) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.code && !e.repeat) take(e.code);
  }, true);
  window.addEventListener('mousedown', (e) => {
    if (!waiting) return;
    if (e.button > 2 || e.button === 1) { e.preventDefault(); e.stopImmediatePropagation(); take(`Mouse${e.button + 1}`); }
    else if (!root.contains(e.target)) { waiting = ''; draw(); }
  }, true);
  onKeys(draw);
  onLanguage(draw);
  draw();
}
