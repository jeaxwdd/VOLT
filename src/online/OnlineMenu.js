// The "Online" tab: create a room, join one with its code.
import { connect, DEFAULT_PORT } from './OnlineGame.js';
import { isCode } from './p2p.js';
import { settingsManager } from '../core/SettingsManager.js';
import { soundManager } from '../audio/SoundEngine.js';
import { t, onLanguage } from '../core/i18n.js';

const $ = (id) => document.getElementById(id);

export function setupOnlineMenu(app) {
  const desk = window.desktop?.host ? window.desktop : null; // only the .exe can open a room
  const saved = () => ({ name: '', recent: [], roomName: '', max: 8, port: DEFAULT_PORT, ...settingsManager.get('online') });
  const save = (o) => settingsManager.set('online', { ...saved(), ...o });
  let hosting = null, busy = false; // hosting: { port, key, code, ips }

  let last = [''];
  const status = (text, bad = false, args = []) => {
    last = [text, bad, args];
    $('on-status').textContent = t(text, ...args);
    $('on-status').classList.toggle('bad', bad);
  };
  const playerName = () => {
    const name = $('on-name').value.trim() || `${t('Player')}${Math.floor(Math.random() * 900 + 100)}`;
    $('on-name').value = name;
    save({ name });
    return name;
  };

  async function join(address, pass = '', key = '') {
    if (busy || app.online) return;
    busy = true;
    status('Connecting...');
    try {
      await connect(app, { address, name: playerName(), pass, key });
      status('');
      if (!key) {
        const clean = address.trim();
        if (!isCode(clean)) save({ recent: [clean, ...saved().recent.filter(a => a !== clean)].slice(0, 5) });
        drawRecent();
      }
    } catch (e) {
      status(e.message, true);
    } finally { busy = false; }
  }

  // ---------- create ----------
  const drawHosting = () => {
    $('on-create-form').classList.toggle('hidden', !!hosting || !desk);
    $('on-hosting').classList.toggle('hidden', !hosting);
    if (!hosting) return;
    $('on-share').textContent = hosting.code || t('No code: the internet could not be reached.');
    $('on-share').parentElement.classList.toggle('no-code', !hosting.code);
    $('on-copy').classList.toggle('hidden', !hosting.code);
    $('on-ips').textContent = hosting.ips.length ? t('If the code does not work, on the same Wi-Fi or a VPN: {0}', hosting.ips.join('  /  ')) : '';
  };
  $('on-create').addEventListener('click', async () => {
    if (busy) return;
    soundManager.playUIClick();
    const name = $('on-room-name').value.trim(), port = +$('on-port').value || DEFAULT_PORT, max = +$('on-max').value;
    save({ roomName: name, port, max });
    status('Opening the room...');
    busy = true;
    const res = await desk.host({ name: name || t("{0}'s room", playerName()), password: $('on-room-pass').value, maxPlayers: max, port }).finally(() => { busy = false; });
    if (res.error) return status(res.error, true, res.args);
    hosting = res;
    drawHosting();
    join(`127.0.0.1:${hosting.port}`, '', hosting.key);
  });
  $('on-rejoin').addEventListener('click', () => join(`127.0.0.1:${hosting.port}`, '', hosting.key));
  $('on-close').addEventListener('click', async () => {
    soundManager.playUIClick();
    await desk.stopHost();
    hosting = null;
    drawHosting();
    status('Room closed.');
  });
  const copy = (id) => async () => {
    try { await navigator.clipboard.writeText($(id).textContent); status('Code copied. Send it to your friends.'); }
    catch { status('Could not copy. Select the code and copy it by hand.', true); }
  };
  $('on-copy').addEventListener('click', copy('on-share'));

  // ---------- join ----------
  $('on-join-form').addEventListener('submit', (e) => {
    e.preventDefault();
    soundManager.playUIClick();
    join($('on-address').value, $('on-pass').value);
  });
  const recentRow = (address) => {
    const row = document.createElement('button'), b = document.createElement('b');
    row.type = 'button';
    row.className = 'on-room';
    b.textContent = address;
    row.append(b);
    row.addEventListener('click', () => { $('on-address').value = address; join(address, $('on-pass').value); });
    return row;
  };
  const drawRecent = () => {
    const list = saved().recent;
    $('on-recent-box').classList.toggle('hidden', !list.length);
    $('on-recent').replaceChildren(...list.map(recentRow));
  };
  onLanguage(() => { drawRecent(); drawHosting(); status(...last); });

  const s = saved();
  $('on-name').value = s.name;
  $('on-name').addEventListener('change', () => save({ name: $('on-name').value.trim() }));
  $('on-room-name').value = s.roomName;
  $('on-max').value = String(s.max);
  $('on-port').value = s.port;
  drawRecent();
  drawHosting();
  if (!desk) {
    $('on-no-desk').classList.remove('hidden');
    // Opened from a friend's PC (http://<ip>:27900): that address is the room
    if (location.protocol === 'http:') $('on-address').value = location.host;
  }
  return { status };
}
