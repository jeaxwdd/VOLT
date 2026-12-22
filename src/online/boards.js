// Boards on the walls of the Free Room. One board is one picture and one draw call,
// however many buttons are on it. Sizes and places on a board are in metres.
import * as THREE from 'three';
import { mapImage } from './mapPictures.js';

export const FONT = "Bahnschrift, 'Segoe UI', sans-serif";
// Direction a board faces -> rotation, and which way is "right" for somebody reading it
const FACE = { s: [0, 1, 0], n: [Math.PI, -1, 0], e: [Math.PI / 2, 0, -1], w: [-Math.PI / 2, 0, 1] };

// Colours go to the screen as painted. Marked as sRGB, every upload took the slow road through
// the driver and a moving screen made the game stutter (20 ms frames instead of 5)
const boardMaterial = (map) => {
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, fog: false });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <colorspace_fragment>', ''); };
  m.customProgramCacheKey = () => 'board';
  return m;
};

export class Board {
  constructor(scene, x, y, z, w, h, face, scale = 80, zoom = 1) { // zoom: the whole board smaller or bigger, places on it stay the same
    Object.assign(this, { x, y, z, w, h, face, scale, zoom, items: [], key: '' });
    [this.rot, this.rx, this.rz] = FACE[face];
    this.cv = document.createElement('canvas');
    this.cv.width = Math.round(w * scale); this.cv.height = Math.round(h * scale);
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.anisotropy = 8;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * zoom, h * zoom), boardMaterial(this.tex));
    this.mesh.position.set(x, y, z);
    this.mesh.rotation.y = this.rot;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  // Draws (and uploads the picture) only when something on it changed. null hides it
  show(o) {
    this.mesh.visible = !!o;
    if (!o) { this.items = []; return; }
    this.items = o.items;
    const key = JSON.stringify(o);
    if (key === this.key) return;
    this.key = key;
    const g = this.cv.getContext('2d'), s = this.scale;
    g.setTransform(s, 0, 0, s, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    g.beginPath(); g.roundRect(0.02, 0.02, this.w - 0.04, this.h - 0.04, Math.min(0.22, this.h * 0.12));
    g.fillStyle = this.dark ? 'rgba(26,15,21,0.97)' : 'rgba(15,18,24,0.96)'; g.fill();
    g.lineWidth = 0.035; g.strokeStyle = o.accent + '66'; g.stroke();
    for (const i of o.items) if (i.art) { g.save(); i.art(g); g.restore(); } else (i.text !== undefined ? this.write : this.button).call(this, g, i, i.accent || o.accent);
    this.tex.needsUpdate = true;
  }

  // Shrinks a text until it fits
  fit(g, text, weight, size, max) {
    for (let k = 0; k < 12; k++) {
      g.font = `${weight} ${size}px ${FONT}`;
      if (g.measureText(text).width <= max) break;
      size *= 0.92;
    }
  }

  // { x, y (middle), w, text, size, color, align, wrap }
  write(g, i) {
    g.fillStyle = i.color || '#ffffff';
    g.textBaseline = 'middle';
    g.textAlign = i.align || 'left';
    const x = i.x + (i.align === 'center' ? i.w / 2 : i.align === 'right' ? i.w : 0);
    if (!i.wrap) { this.fit(g, i.text, i.weight || 600, i.size, i.w); g.fillText(i.text, x, i.y); return; }
    g.font = `${i.weight || 500} ${i.size}px ${FONT}`;
    let line = '', y = i.y;
    for (const word of i.text.split(' ')) {
      if (line && g.measureText(line + word).width > i.w) { g.fillText(line.trim(), x, y); y += i.size * 1.3; line = ''; }
      line += word + ' ';
    }
    g.fillText(line.trim(), x, y);
  }

  // A picture that fills its place, darker below where the name stands
  picture(g, i, accent) {
    const m = mapImage(i.pic), k = Math.max(i.w / m.width, i.h / m.height), w = i.w / k, h = i.h / k, bar = Math.min(i.h * 0.5, i.bar || 0.9);
    g.save();
    g.beginPath(); g.roundRect(i.x, i.y, i.w, i.h, 0.13); g.clip();
    g.drawImage(m, (m.width - w) / 2, (m.height - h) / 2, w, h, i.x, i.y, i.w, i.h);
    const shade = g.createLinearGradient(0, i.y + i.h - bar, 0, i.y + i.h);
    shade.addColorStop(0, 'rgba(10,12,16,0)'); shade.addColorStop(0.55, 'rgba(10,12,16,0.72)'); shade.addColorStop(1, 'rgba(10,12,16,0.92)');
    g.fillStyle = shade; g.fillRect(i.x, i.y + i.h - bar, i.w, bar);
    g.restore();
    g.beginPath(); g.roundRect(i.x, i.y, i.w, i.h, 0.13);
    g.lineWidth = i.on ? 0.09 : 0.02; g.strokeStyle = i.on ? accent : '#3a414e'; g.stroke();
    if (i.title) {
      g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = i.on ? accent : '#ffffff';
      this.fit(g, i.title, 600, 0.34, i.w - 0.3);
      g.fillText(i.title, i.x + 0.15, i.y + i.h - 0.24);
    }
    (i.votes || []).forEach((c, n) => { g.fillStyle = c; g.beginPath(); g.arc(i.x + i.w - 0.22 - n * 0.27, i.y + 0.22, 0.1, 0, 7); g.fill(); g.lineWidth = 0.025; g.strokeStyle = '#101318'; g.stroke(); });
  }

  // { x, y, w, h, title, sub, on, off, fill, ink, center, votes, bet, pic, action }
  button(g, i, accent) {
    if (i.pic) return this.picture(g, i, accent);
    g.beginPath(); g.roundRect(i.x, i.y, i.w, i.h, Math.min(0.13, i.h * 0.28));
    const shade = g.createLinearGradient(0, i.y, 0, i.y + i.h);
    shade.addColorStop(0, i.fill || (i.on ? accent + '55' : '#2b313c')); shade.addColorStop(1, i.fill || (i.on ? accent + '2e' : '#222731'));
    g.fillStyle = shade; g.fill();
    if (i.on) { g.lineWidth = Math.min(0.055, i.h * 0.1); g.strokeStyle = accent; g.stroke(); } else if (!i.fill) { g.lineWidth = 0.02; g.strokeStyle = '#3a414e'; g.stroke(); }
    const pad = Math.min(0.2, i.w * 0.1), x = i.center ? i.x + i.w / 2 : i.x + pad, votes = i.votes?.length || 0, room = i.w - pad * 2 - (votes && !i.center ? 0.2 + votes * 0.16 : 0) - (i.note ? 0.45 : 0);
    g.textAlign = i.center ? 'center' : 'left';
    g.textBaseline = 'middle';
    g.fillStyle = i.off ? '#6a7180' : i.ink || '#ffffff';
    this.fit(g, i.title, 600, Math.min(0.62, i.h * (i.sub ? 0.36 : 0.42)), room);
    g.fillText(i.title, x, i.y + i.h * (i.sub ? 0.36 : 0.53));
    if (i.note) { g.textAlign = 'right'; g.fillStyle = i.on ? accent : '#8c95a5'; g.font = `500 ${i.h * 0.38}px ${FONT}`; g.fillText(i.note, i.x + i.w - pad * 0.8, i.y + i.h * 0.53); }
    if (i.sub) {
      g.fillStyle = i.off ? '#5b6270' : i.ink || '#aab1bf';
      this.fit(g, i.sub, 500, Math.min(0.3, i.h * 0.24), i.w - pad * 2);
      g.fillText(i.sub, x, i.y + i.h * 0.73);
    }
    if (i.bet) { // chips lying on it
      const h = Math.min(0.26, i.h * 0.42);
      g.font = `700 ${h * 0.72}px ${FONT}`;
      const w = Math.max(h, g.measureText(i.bet).width + h * 0.6), bx = i.x + i.w - w - 0.03, by = i.y + i.h - h - 0.03;
      g.beginPath(); g.roundRect(bx, by, w, h, h / 2); g.fillStyle = '#ffd35c'; g.fill(); g.lineWidth = 0.015; g.strokeStyle = '#5a3a08'; g.stroke();
      g.fillStyle = '#2a1a04'; g.textAlign = 'center'; g.fillText(i.bet, bx + w / 2, by + h * 0.54);
    }
    (i.votes || []).forEach((c, k) => { g.fillStyle = c; g.beginPath(); g.arc(i.x + i.w - 0.2 - k * 0.2, i.y + 0.2, 0.075, 0, 7); g.fill(); });
  }

  // What a ray hits: distance and the button there, if any
  pick(o, d) {
    if (!this.mesh.visible) return null;
    const side = this.rx ? 'z' : 'x', t = (this[side] - o[side]) / d[side];
    if (!(t > 0) || d[side] * (this.face === 's' || this.face === 'e' ? 1 : -1) > 0) return null; // from behind
    const px = ((o.x + d.x * t - this.x) * this.rx + (o.z + d.z * t - this.z) * this.rz) / this.zoom + this.w / 2, py = this.h / 2 + (this.y - o.y - d.y * t) / this.zoom;
    if (px < 0 || py < 0 || px > this.w || py > this.h) return null;
    return { t, board: this, item: this.items.find(i => i.action && px >= i.x && px <= i.x + i.w && py >= i.y && py <= i.y + i.h) || null };
  }
}

// Frame around the button under the crosshair
export class Pointer {
  constructor(scene) {
    this.line = new THREE.LineSegments(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 0, 0, 1, -1, 0, 1, -1, 0, 0, -1, 0, 0, -1, 0, 0, 0, 0], 3)),
      new THREE.LineBasicMaterial({ color: 0xffffff, fog: false })
    );
    this.fill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, -0.5, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false, fog: false }));
    this.root = new THREE.Group();
    this.root.add(this.line, this.fill);
    this.root.visible = false;
    scene.add(this.root);
  }
  at(hit) {
    this.root.visible = !!hit?.item;
    if (!hit?.item) return;
    const b = hit.board, i = hit.item, u = (i.x - b.w / 2) * b.zoom, out = 0.03;
    const nx = b.face === 'e' ? out : b.face === 'w' ? -out : 0, nz = b.face === 's' ? out : b.face === 'n' ? -out : 0;
    this.root.position.set(b.x + b.rx * u + nx, b.y + (b.h / 2 - i.y) * b.zoom, b.z + b.rz * u + nz);
    this.root.rotation.y = b.rot;
    this.root.scale.set(i.w * b.zoom, i.h * b.zoom, 1);
  }
}
