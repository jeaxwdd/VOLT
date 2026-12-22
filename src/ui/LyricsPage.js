// Settings > Song lyrics: where the lyrics float in the sky, how big and in which colors
import { t, onLanguage } from '../core/i18n.js';
import { LYRICS, lyricsSettings, setLyrics, onLyrics, lyricColors, drawLyrics } from '../online/lyrics.js';

const RANGES = {
  size: ['Size', 40, 160, 5, v => `${v}%`], up: ['Height in the sky', -15, 45, 1, v => `${v}°`],
  side: ['Left or right', -60, 60, 1, v => v < 0 ? t('{0}° left', -v) : v > 0 ? t('{0}° right', v) : t('middle')],
  timing: ['Timing', -3, 3, 0.1, v => `${v > 0 ? '+' : ''}${v.toFixed(1)} s`]
};
export function setupLyricsPage(root) {
  const pick = (name, label, options) => `<div class="form-row"><label for="ly-${name}">${t(label)}</label><select id="ly-${name}" data-set="${name}">${Object.entries(options).map(([v, text]) => `<option value="${v}">${t(text)}</option>`).join('')}</select></div>`;
  const build = () => {
    root.innerHTML = `<div class="settings-layout"><div class="settings-card">
      <div class="form-row checkbox-row"><input type="checkbox" id="ly-on" data-set="on"><label for="ly-on">${t('Show the lyrics of the song you hear in Spotify')}</label></div>
      <small class="helper-text">${t(window.desktop?.music ? 'On the parkour courses, while Spotify plays on this PC. The name of the song is sent to lrclib.net to find its lyrics. L switches them on and off in the game.' : 'Works only in the Windows app.')}</small>
      ${pick('place', 'Place', { around: 'All around me', course: 'Along the course', view: 'Always where I look' })}
      ${Object.entries(RANGES).map(([k, [label, min, max, step]]) => `<div class="form-row"><label for="ly-${k}">${t(label)}</label><div class="range-with-val"><input type="range" id="ly-${k}" data-set="${k}" min="${min}" max="${max}" step="${step}"><span class="range-disp" data-value="${k}"></span></div></div>`).join('')}
      <small class="helper-text">${t('Lyrics too late? Move the timing to the right.')}</small></div>
      <div class="settings-card"><canvas class="lyrics-preview" width="640" height="360" role="img" aria-label="${t('Preview')}"></canvas>
      ${pick('colors', 'Colors', { cover: 'From the cover of the song', white: 'White', own: 'My own color' })}
      <div class="form-row"><label for="ly-color">${t('My own color')}</label><input type="color" id="ly-color" data-set="color"></div>
      <div class="form-row checkbox-row"><input type="checkbox" id="ly-next" data-set="next"><label for="ly-next">${t('Show the next line too')}</label></div>
      <button type="button" class="btn-secondary" data-standard>${t('All back to standard')}</button></div></div>`;
    fill();
  };
  const small = document.createElement('canvas'); small.width = 1536; small.height = 400;
  const fill = () => {
    const s = lyricsSettings();
    for (const el of root.querySelectorAll('[data-set]')) { const v = s[el.dataset.set]; if (el.type === 'checkbox') el.checked = v; else if (el.value !== String(v)) el.value = v; }
    for (const el of root.querySelectorAll('[data-value]')) el.textContent = RANGES[el.dataset.value][4](s[el.dataset.value]);
    root.querySelector('#ly-color').closest('.form-row').classList.toggle('hidden', s.colors !== 'own');
    // What you would see when you look straight ahead along the course
    const g = root.querySelector('canvas').getContext('2d'), W = 640, H = 360, sky = g.createLinearGradient(0, 0, 0, H);
    for (const [at, c] of [[0, '#1a2148'], [0.3, '#48407a'], [0.46, '#a8618a'], [0.54, '#ffd2a0'], [0.56, '#3d3c66'], [1, '#151831']]) sky.addColorStop(at, c);
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    drawLyrics(small.getContext('2d'), 1536, 400, t('This is the line you hear now'), s.next ? t('and this one comes next') : '', lyricColors(s));
    const f = W / 2 / Math.tan(103 / 2 * Math.PI / 180), rad = Math.PI / 180, w = f * s.size / 100;
    g.drawImage(small, W / 2 + Math.tan(s.side * rad) * f - w / 2, H / 2 - Math.tan(s.up * rad) * f - w * 0.13, w, w * 400 / 1536);
    g.fillStyle = '#6d6472'; g.beginPath(); g.moveTo(230, H); g.lineTo(290, 232); g.lineTo(350, 232); g.lineTo(410, H); g.fill();
    g.fillStyle = '#e8b04a'; g.fillRect(300, 205, 44, 8); g.fillStyle = '#4fb286'; g.fillRect(352, 194, 30, 6);
  };
  root.addEventListener('input', (e) => {
    const el = e.target, k = el.dataset.set;
    if (k) setLyrics({ [k]: el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value });
  });
  root.addEventListener('click', (e) => { if (e.target.closest('[data-standard]')) setLyrics({ ...LYRICS, on: lyricsSettings().on }); });
  onLyrics(fill);
  onLanguage(build);
  build();
}
