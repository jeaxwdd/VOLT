// The line that is being sung right now in Spotify, floating in the sky of the parkour courses.
// The song comes from the desktop app (electron/music.cjs), the timed lyrics from lrclib.net.
import * as THREE from 'three';
import { settingsManager } from '../core/SettingsManager.js';
const FONT = "Bahnschrift, 'Segoe UI', sans-serif"; // as in boards.js, which only Vite can load

export const LYRICS = { on: false, place: 'around', side: 0, up: 18, size: 100, colors: 'cover', color: '#ffd166', next: true, timing: 0 };
export const lyricsSettings = () => ({ ...LYRICS, ...settingsManager.get('lyrics') });

// "[01:02.50] text" -> [{ at: 62500, text }], in order. One line of text may carry several times
export function parseLrc(lrc) {
  const out = [];
  for (const row of String(lrc || '').split('\n')) {
    const times = [...row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const text = row.replace(/\[[^\]]*\]/g, '').replace(/<\d+:[\d.]+>/g, '').trim();
    for (const t of times) out.push({ at: (t[1] * 60 + +t[2]) * 1000, text });
  }
  return out.sort((a, b) => a.at - b.at);
}
// Which line is being sung: -1 before the first one
export function lineAt(lines, ms) {
  let a = 0, b = lines.length;
  while (a < b) { const m = (a + b) >> 1; if (lines[m].at <= ms) a = m + 1; else b = m; }
  return a - 1;
}
// "Song (feat. X) - Remastered 2011" is "Song" in the lyrics list
export const plainTitle = (s) => s.replace(/\s*[([](feat|ft|with|remaster|live|deluxe|bonus|explicit)[^)\]]*[)\]]/gi, '').replace(/\s+-\s+.*(remaster|version|edit|mix|live|mono|stereo).*$/i, '').trim() || s;
// The search also returns covers and live takes: the length must fit
export const bestMatch = (list, seconds) => (Array.isArray(list) ? list : []).filter(x => x.syncedLyrics && (!seconds || Math.abs(x.duration - seconds) < 4))
  .sort((a, b) => Math.abs(a.duration - seconds) - Math.abs(b.duration - seconds))[0];

const known = new Map(); // the last songs, so a repeated one is not asked for again
export async function findLyrics({ title, artist, album, length }) {
  const key = `${title}|${artist}|${length}`;
  if (known.has(key)) return known.get(key);
  const ask = async (what, q) => {
    const r = await fetch(`https://lrclib.net/api/${what}?${new URLSearchParams(q)}`, { signal: AbortSignal.timeout(12000) });
    if (r.ok) return r.json();
    if (r.status === 404) return null;
    throw Error(`lyrics: ${r.status}`);
  };
  let hit = length && await ask('get', { track_name: title, artist_name: artist, album_name: album || '', duration: length });
  if (!hit?.syncedLyrics) hit = bestMatch(await ask('search', { track_name: plainTitle(title), artist_name: artist.split(/,|;| & /)[0] }), length);
  const lines = parseLrc(hit?.syncedLyrics);
  if (known.size > 20) known.delete(known.keys().next().value);
  known.set(key, lines);
  return lines;
}

// Two bright colors out of the pixels of a cover (RGBA bytes); a gray cover gives white
export function coverColors(px) {
  const bins = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]], max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    if (d < 40) continue;
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4, w = d * d;
    const n = bins[Math.floor(h * 2) % 12]; n[0] += w; n[1] += r * w; n[2] += g * w; n[3] += b * w;
  }
  const order = bins.map((n, i) => ({ i, n })).filter(b => b.n[0] > px.length * 20).sort((a, b) => b.n[0] - a.n[0]);
  if (!order.length) return ['#ffffff', '#d5dbe8'];
  const far = (a, b) => Math.min((a - b + 12) % 12, (b - a + 12) % 12);
  const first = order[0], second = order.find(b => far(b.i, first.i) > 1 && b.n[0] > first.n[0] * 0.08) || first;
  const bright = (n, white) => { // as light as the color allows, then a bit of white: readable on every sky
    const c = [n[1], n[2], n[3]].map(v => v / n[0]), k = 255 / Math.max(...c);
    return '#' + c.map(v => Math.round(v * k + (255 - v * k) * white).toString(16).padStart(2, '0')).join('');
  };
  return [bright(first.n, 0.3), bright(second.n, second === first ? 0.65 : 0.3)];
}
async function colorsOf(base64) {
  const pic = await createImageBitmap(await (await fetch(`data:image/*;base64,${base64}`)).blob(), { resizeWidth: 32, resizeHeight: 32 });
  const g = new OffscreenCanvas(32, 32).getContext('2d', { willReadFrequently: true });
  g.drawImage(pic, 0, 0); pic.close();
  return coverColors(g.getImageData(0, 0, 32, 32).data);
}

// ---------- the song, shared by every room you enter ----------
export const song = { title: '', artist: '', playing: false, start: 0, since: 0, lines: null, colors: null };
let asked = false, version = 0, inRoom = false;
export function heard(m, now = performance.now()) {
  if (m.cover) return colorsOf(m.cover).then(c => { song.colors = c; version++; }).catch(() => {});
  if (!m.title) { song.title = ''; song.playing = false; song.lines = null; version++; return; }
  song.playing = !!m.playing;
  song.start = now - m.at;
  if (m.title === song.title && m.artist === song.artist && (m.length === song.length || song.lines?.length)) return;
  Object.assign(song, { title: m.title, artist: m.artist || '', length: m.length, lines: null, since: now });
  version++;
  const mine = song.title + song.artist + song.length;
  return findLyrics(m).catch(() => []).then(lines => { if (mine === song.title + song.artist + song.length) { song.lines = lines; song.since = performance.now(); version++; } });
}
// The song is only looked at in a room, while the lyrics are switched on
export function listenToMusic(room = inRoom) {
  inRoom = room;
  if (!window.desktop?.music) return;
  const on = room && lyricsSettings().on;
  if (on && !asked) window.desktop.onMusic(m => heard(m));
  if (on || asked) window.desktop.music(on);
  asked ||= on;
}
const changed = new Set();
export const onLyrics = (f) => { changed.add(f); return () => changed.delete(f); };
export function setLyrics(part) {
  const before = lyricsSettings();
  settingsManager.set('lyrics', { ...before, ...part });
  if ('on' in part && part.on !== before.on) listenToMusic();
  version++;
  for (const f of changed) f();
}
export const lyricColors = (s) => s.colors === 'white' ? ['#ffffff', '#ffffff'] : s.colors === 'own' ? [s.color, s.color] : song.colors || ['#ffffff', '#d5dbe8'];

// ---------- the text in the sky ----------
const W = 1536, H = 402, FAR = 100, RAD = Math.PI / 180;
// Pieces of a sphere around you with the text on them: one ahead, or four, so there is one wherever you look
function ring(s) {
  const at = [], uv = [], index = [], n = 10, count = s.place === 'around' ? 4 : 1;
  const up = s.up * RAD, wide = Math.min(s.size / 100 * 0.93, count > 1 ? 1.5 : 2), high = wide * H / W;
  for (let c = 0; c < count; c++) for (let i = 0; i <= n; i++) for (let j = 0; j < 2; j++) {
    const a = c * Math.PI / 2 - s.side * RAD - (i / n - 0.5) * wide / Math.cos(up), b = up + (j - 0.5) * high;
    at.push(-Math.sin(a) * Math.cos(b) * FAR, Math.sin(b) * FAR, -Math.cos(a) * Math.cos(b) * FAR);
    uv.push(i / n, j);
    if (i < n && !j) { const k = at.length / 3 - 1; index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

export class SkyLyrics {
  constructor(renderer, scene, camera) {
    this.s = lyricsSettings();
    this.off = onLyrics(() => { this.s = lyricsSettings(); this.mesh.geometry.dispose(); this.mesh.geometry = ring(this.s); });
    this.canvas = new OffscreenCanvas(W / 1.5, H / 1.5); // small: a new line has to fit into one frame
    this.g = this.canvas.getContext('2d', { willReadFrequently: true }); // drawn by the processor: nothing to wait for on the graphics card
    this.g.scale(1 / 1.5, 1 / 1.5);
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter;
    this.flow = { uEdge: { value: new THREE.Vector2(1, 1) }, uRow: { value: new THREE.Vector2(0, 0) }, uSlide: { value: 0 } };
    const material = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, fog: false, opacity: 0 });
    material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.flow);
      // As far away as the sky: every platform is drawn in front of it, so it never hides where you jump
      sh.vertexShader = 'uniform float uSlide;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y -= uSlide;')
        .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = gl_Position.w * 0.99999;');
      // What was sung already is bright, the rest of the line waits
      sh.fragmentShader = 'uniform vec2 uEdge, uRow;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        if (vMapUv.y > uRow.y) { float e = vMapUv.y > uRow.x ? uEdge.x : uEdge.y; diffuseColor.a *= mix(1.0, 0.5, smoothstep(e - 0.03, e + 0.03, vMapUv.x)); }`);
    };
    this.mesh = new THREE.Mesh(ring(this.s), material);
    this.mesh.renderOrder = -1;
    this.mesh.frustumCulled = false;                       // it is all around you
    this.mesh.layers.set(3); camera.layers.enable(3); // not on the live screens of the hall
    this.shown = ''; this.yaw = null; this.drawn = ''; this.check = 0; this.rows = null; this.from = this.to = 0;
    renderer.compile(this.mesh, camera, scene); // now, not in the middle of a jump
    renderer.initTexture(this.tex);
    scene.add(this.mesh);
    this.mesh.visible = false;
  }

  // [text, next, from, to] to show now; from and to are game times
  now(now) {
    if (!this.s.on || !song.title || !song.playing) return ['', '', 0, 0];
    const name = `♪ ${song.title}`, start = song.start - this.s.timing * 1000;
    if (!song.lines?.length) return now - song.since < 6000 ? [name, song.artist, 0, 0] : ['', '', 0, 0]; // still looking, or nobody wrote them down
    const i = lineAt(song.lines, now - start), line = song.lines[i], next = song.lines[i + 1];
    if (!line) return [name, song.artist, 0, 0];
    const from = start + line.at, len = Math.min(next ? (next.at - line.at) * 0.95 : 4000, 400 + line.text.length * 110); // a long pause is not part of the line
    return [line.text || '♪', this.s.next ? next?.text || '' : '', from, from + len];
  }

  // aim: where the course goes (x, z), null when you are not on a course
  update(now, delta, camera, camYaw, aim) {
    if (now > this.check) { // 30 times a second is enough to look at the clock
      this.check = now + 33;
      const [text, next, from, to] = aim ? this.now(now) : ['', '', 0, 0], line = text && `${text}\n${next}\n${version}`;
      if (text && line !== this.drawn) { this.rows = drawLyrics(this.g, W, H, text, next, lyricColors(this.s)); this.tex.needsUpdate = true; this.drawn = line; }
      const is = text && text + Math.round(from / 300);
      if (is !== this.shown && text) { this.mesh.material.opacity = 0; this.flow.uSlide.value = FAR * 0.09; } // comes up from where it waited
      this.shown = is; this.from = from; this.to = to;
    }
    const m = this.mesh, want = this.shown ? 1 : 0, u = this.flow;
    if (!want && !m.visible) { this.yaw = null; return; }
    m.material.opacity += (want - m.material.opacity) * Math.min(1, delta * 9);
    m.visible = want || m.material.opacity > 0.02;
    u.uSlide.value *= Math.max(0, 1 - delta * 9);
    const { list, split, bottom } = this.rows, all = list[0].w + (list[1]?.w || 0);
    const done = this.to > this.from ? Math.min(1, (now - this.from) / (this.to - this.from)) * (all + 0.06) - 0.03 : 9;
    u.uEdge.value.set(list[0].x + done, list[1] ? list[1].x + done - list[0].w : 9);
    u.uRow.value.set(split, bottom);
    const p = camera.position;
    let yaw = this.yaw ?? camYaw;
    if (this.s.place === 'view') yaw = camYaw;
    else if (aim && Math.hypot(aim.x - p.x, aim.z - p.z) > 5) yaw = Math.atan2(p.x - aim.x, p.z - aim.z);
    // Turns slowly to the new direction, and moves along with you: it keeps its size and place while you run
    const turn = this.yaw === null ? 0 : Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw = this.yaw === null ? yaw : this.yaw + turn * Math.min(1, delta * (this.s.place === 'view' ? 5 : 1.2));
    m.position.copy(p);
    m.rotation.y = this.yaw;
  }

  dispose() {
    this.off();
    this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.tex.dispose();
  }
}

// One or two rows with the line, below it the next one, smaller. Only letters, with a side like cut out of a block.
// Gives back where the rows are (0 to 1), for the part that was sung already
export function drawLyrics(g, W, H, text, next, [one, two]) {
  g.clearRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const room = W * 0.95, wide = (row) => Math.min(room, g.measureText(row).width);
  const rows = (size) => {
    g.font = `700 ${size}px ${FONT}`;
    if (g.measureText(text).width <= room) return [text];
    const words = text.split(' ');
    let best = null;
    for (let i = 1; i < words.length; i++) {
      const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')], w = Math.max(...pair.map(x => g.measureText(x).width));
      if (!best || w < best.w) best = { w, pair };
    }
    return best && best.w <= room ? best.pair : null;
  };
  let size = 118, list;
  while (!(list = rows(size)) && size > 40) size -= 6;
  list ||= [text];
  const fade = (dark) => {
    const f = g.createLinearGradient(W * 0.2, 0, W * 0.8, 0);
    [one, two].forEach((c, k) => f.addColorStop(k, '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * dark).toString(16).padStart(2, '0')).join('')));
    return f;
  };
  const front = fade(1), side = fade(0.36);
  const put = (row, y, px) => {
    g.fillStyle = side;
    for (let d = Math.round(px / 14); d > 0; d -= 2) g.fillText(row, W / 2 + d * 0.5, y + d, room);
    g.fillStyle = front; g.fillText(row, W / 2, y, room);
  };
  const top = H * 0.4 - (list.length - 1) * size * 0.56;
  list.forEach((row, i) => put(row, top + i * size * 1.12, size));
  const where = list.map(row => { const w = wide(row) / W; return { x: 0.5 - w / 2, w }; });
  if (next) { g.font = `600 52px ${FONT}`; g.globalAlpha = 0.6; put(next, H - 40, 52); g.globalAlpha = 1; }
  return { list: where, split: list[1] ? 1 - (top + size * 0.56) / H : 0, bottom: 74 / H };
}
