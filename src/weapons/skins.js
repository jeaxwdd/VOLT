// Weapon skins: one painted picture each, made the first time somebody wears it.
import * as THREE from 'three';
import { ITEMS } from '../../shared/casino.mjs';

const S = 512;
let seed = 1;
const rnd = (a = 1, b = 0) => { seed = seed * 16807 % 2147483647; return b + (seed / 2147483647) * (a - b); };
const pick = (a) => a[Math.floor(rnd(a.length))];
const fill = (g, c) => { g.fillStyle = c; g.fillRect(0, 0, S, S); };
// Draws something so that it continues on the other side of the picture
const wrap = (g, x, y, r, f) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -r && x + dx < S + r && y + dy > -r && y + dy < S + r) { g.save(); g.translate(x + dx, y + dy); f(); g.restore(); } };
const camo = (colors, n = 70) => (g) => {
  fill(g, colors[0]);
  for (let i = 0; i < n; i++) {
    const r = rnd(70, 25), pts = Array.from({ length: 9 }, (_, k) => [k / 9 * 6.283, r * rnd(1.25, 0.45)]), c = pick(colors.slice(1));
    wrap(g, rnd(S), rnd(S), 100, () => {
      g.scale(1.5, 0.8); g.fillStyle = c; g.beginPath();
      pts.forEach(([a, l], k) => { const [b, m] = pts[(k + 1) % 9], x = Math.cos(a) * l, y = Math.sin(a) * l, X = Math.cos(b) * m, Y = Math.sin(b) * m; if (!k) g.moveTo((x + X) / 2, (y + Y) / 2); const [e, q] = pts[(k + 2) % 9]; g.quadraticCurveTo(X, Y, (X + Math.cos(e) * q) / 2, (Y + Math.sin(e) * q) / 2); });
      g.fill();
    });
  }
};
const stripes = (base, line) => (g) => {
  fill(g, base); g.fillStyle = line;
  for (let i = 0; i < 26; i++) {
    const x = i / 26 * S, w = rnd(15, 6), bend = rnd(34, -34), y = rnd(S), l = rnd(260, 120);
    for (const dy of [-S, 0]) { g.beginPath(); g.moveTo(x, y + dy); g.quadraticCurveTo(x + bend + w, y + dy + l / 2, x + bend * 0.4, y + dy + l); g.quadraticCurveTo(x + bend - w, y + dy + l / 2, x, y + dy); g.fill(); }
  }
};
const glow = (g, x, y, r, c) => wrap(g, x, y, r, () => { const l = g.createRadialGradient(0, 0, 0, 0, 0, r); l.addColorStop(0, c); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(-r, -r, 2 * r, 2 * r); });
const crack = (g, c, w, n) => { g.strokeStyle = c; g.lineWidth = w; g.lineJoin = 'round'; for (let i = 0; i < n; i++) { let x = rnd(S), y = rnd(S); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) g.lineTo(x += rnd(60, -60), y += rnd(60, -60)); g.stroke(); } };

const gem = (hue) => (g) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const X = x * 64, Y = y * 64; [[0, 0, 64, 0], [64, 0, 64, 64], [64, 64, 0, 64], [0, 64, 0, 0]].forEach(([a, b, c, d]) => { g.fillStyle = `hsl(${hue},85%,${Math.round(rnd(58, 20))}%)`; g.beginPath(); g.moveTo(X + 32, Y + 32); g.lineTo(X + a, Y + b); g.lineTo(X + c, Y + d); g.fill(); }); } g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1.5; for (let k = 0; k < 8; k++) { g.strokeRect(k * 64, -2, 64, S + 4); g.strokeRect(-2, k * 64, S + 4, 64); } };

// draw, metal, rough, light (glows by itself)
const PAINT = {
  forest: { draw: camo(['#56663a', '#39482a', '#7f8757', '#2a2f22', '#8a7a52']), metal: 0.15, rough: 0.65 },
  desert: { draw: camo(['#c4a679', '#a07f55', '#dcc79f', '#7d6244']), metal: 0.15, rough: 0.65 },
  arctic: { draw: camo(['#dfe6ec', '#aebccb', '#f8fbff', '#7f93a8']), metal: 0.2, rough: 0.5 },
  hazard: { draw: (g) => { fill(g, '#e8b41f'); g.fillStyle = '#17181b'; for (let i = -8; i < 8; i++) { g.beginPath(); const x = i * 128; g.moveTo(x, 0); g.lineTo(x + 64, 0); g.lineTo(x + 64 + S, S); g.lineTo(x + S, S); g.fill(); } crack(g, 'rgba(0,0,0,.25)', 2, 14); }, metal: 0.3, rough: 0.5 },
  carbon: { draw: (g) => { fill(g, '#22252b'); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const up = (x + y) % 2, l = g.createLinearGradient(x * 16, y * 16, x * 16 + (up ? 16 : 0), y * 16 + (up ? 0 : 16)); l.addColorStop(0, '#15171b'); l.addColorStop(0.5, '#4a505b'); l.addColorStop(1, '#15171b'); g.fillStyle = l; g.fillRect(x * 16, y * 16, 16, 16); } }, metal: 0.55, rough: 0.28 },
  digital: { draw: (g) => { fill(g, '#2c5db0'); for (let i = 0; i < 1500; i++) { g.fillStyle = pick(['#1b3a78', '#4d86e0', '#9cc3ff', '#12264f', '#2c5db0']); g.fillRect(Math.floor(rnd(32)) * 16, Math.floor(rnd(32)) * 16, 16 * Math.ceil(rnd(3)), 16); } }, metal: 0.3, rough: 0.45 },
  zebra: { draw: stripes('#eeeeee', '#141416'), metal: 0.1, rough: 0.5 },
  tiger: { draw: stripes('#e58a22', '#1c120c'), metal: 0.15, rough: 0.5 },
  blossom: {
    draw: (g) => {
      fill(g, '#2a2740'); for (let i = 0; i < 10; i++) glow(g, rnd(S), rnd(S), 130, 'rgba(240,130,175,.28)'); crack(g, '#5a3a3c', 6, 5);
      for (let i = 0; i < 80; i++) { const r = rnd(20, 8), a = rnd(6), c = pick(['#ffc1d6', '#ff9dbf', '#ffe3ec']); wrap(g, rnd(S), rnd(S), 40, () => { g.rotate(a); g.fillStyle = c; for (let k = 0; k < 5; k++) { g.rotate(1.2566); g.beginPath(); g.ellipse(0, -r * 0.62, r * 0.36, r * 0.55, 0, 0, 7); g.fill(); } g.fillStyle = '#d8476f'; g.beginPath(); g.arc(0, 0, r * 0.2, 0, 7); g.fill(); }); }
    }, metal: 0.2, rough: 0.4
  },
  frost: { draw: (g) => { fill(g, '#7cc4e8'); for (let i = 0; i < 26; i++) glow(g, rnd(S), rnd(S), 110, pick(['rgba(255,255,255,.55)', 'rgba(30,90,170,.5)'])); crack(g, 'rgba(255,255,255,.8)', 2, 40); crack(g, 'rgba(20,70,140,.5)', 3, 14); }, metal: 0.5, rough: 0.16 },
  neon: { draw: (g) => { fill(g, '#0d1020'); for (const [w, c] of [[10, 'rgba(55,230,200,.22)'], [3, '#5dffe4']]) { g.strokeStyle = c; g.lineWidth = w; for (let k = 0; k <= 8; k++) { g.beginPath(); g.moveTo(k * 64, 0); g.lineTo(k * 64, S); g.moveTo(0, k * 64); g.lineTo(S, k * 64); g.stroke(); } } for (let i = 0; i < 12; i++) { g.fillStyle = pick(['rgba(255,61,190,.85)', 'rgba(55,230,200,.7)']); g.fillRect(Math.floor(rnd(8)) * 64 + 4, Math.floor(rnd(8)) * 64 + 4, 56, 56); } }, metal: 0.2, rough: 0.35, light: 0.75 },
  scale: { draw: (g) => { fill(g, '#0f3a22'); for (let y = 0; y <= 17; y++) for (let x = 0; x <= 16; x++) { const X = x * 32 + (y % 2) * 16, Y = y * 32 - 16, l = g.createRadialGradient(X, Y - 6, 2, X, Y, 24); l.addColorStop(0, '#7af0a0'); l.addColorStop(0.5, '#2a9a55'); l.addColorStop(1, '#0a2a18'); g.fillStyle = l; g.beginPath(); g.arc(X, Y, 20, 0, Math.PI); g.lineTo(X - 20, Y - 14); g.lineTo(X + 20, Y - 14); g.fill(); } }, metal: 0.6, rough: 0.25 },
  lava: { draw: (g) => { fill(g, '#1a0f0d'); for (let i = 0; i < 14; i++) glow(g, rnd(S), rnd(S), 90, 'rgba(255,70,10,.5)'); crack(g, 'rgba(255,90,20,.5)', 14, 22); crack(g, '#ff7a1f', 6, 26); crack(g, '#ffe08a', 2, 26); }, metal: 0.2, rough: 0.5, light: 0.9 },
  galaxy: { draw: (g) => { fill(g, '#0d0a24'); for (let i = 0; i < 26; i++) glow(g, rnd(S), rnd(S), rnd(150, 60), pick(['rgba(120,70,255,.5)', 'rgba(255,60,170,.32)', 'rgba(40,150,255,.4)'])); for (let i = 0; i < 420; i++) { g.fillStyle = `rgba(255,255,255,${rnd(1, 0.3)})`; const r = rnd(1) < 0.06 ? 3 : 1.3; g.beginPath(); g.arc(rnd(S), rnd(S), r, 0, 7); g.fill(); } }, metal: 0.45, rough: 0.22, light: 0.55 },
  chrome: { draw: (g) => fill(g, '#f4f7fb'), metal: 1, rough: 0.05 },
  gold: { draw: (g) => { fill(g, '#ffc14a'); g.strokeStyle = 'rgba(130,80,10,.35)'; g.lineWidth = 3; for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) wrap(g, x * 102.4 + 51, y * 102.4 + 51, 80, () => { for (let k = 0; k < 4; k++) { g.rotate(Math.PI / 2); g.beginPath(); g.arc(22, 0, 22, Math.PI, 0); g.arc(33, 0, 11, 0, Math.PI, true); g.stroke(); } }); }, metal: 1, rough: 0.16 },
  urban: { draw: camo(['#8a8f98', '#5c6169', '#b5bac2', '#2e3138']), metal: 0.2, rough: 0.6 },
  pinkcamo: { draw: camo(['#e58ab0', '#b8517f', '#ffc4da', '#6e2c4c']), metal: 0.15, rough: 0.55 },
  checker: { draw: (g) => { fill(g, '#ececec'); g.fillStyle = '#17181b'; for (let y = 0; y < 16; y++) for (let x = y % 2; x < 16; x += 2) g.fillRect(x * 32, y * 32, 32, 32); }, metal: 0.2, rough: 0.4 },
  wood: { draw: (g) => { fill(g, '#7a4a28'); for (let i = 0; i < 90; i++) { const y = rnd(S), b = rnd(16, -16); g.strokeStyle = pick(['rgba(50,25,10,.5)', 'rgba(170,110,60,.4)', 'rgba(90,50,25,.6)']); g.lineWidth = rnd(5, 1); g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + b, 340, y - b, S, y); g.stroke(); } for (let i = 0; i < 5; i++) { const x = rnd(S), y = rnd(S); for (let k = 1; k < 5; k++) wrap(g, x, y, 60, () => { g.strokeStyle = 'rgba(50,25,10,.55)'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, 0, k * 11, k * 5, 0, 0, 7); g.stroke(); }); } }, metal: 0.05, rough: 0.45 },
  leopard: { draw: (g) => { fill(g, '#d9a55a'); for (let i = 0; i < 150; i++) { const r = rnd(19, 9), a = rnd(6); wrap(g, rnd(S), rnd(S), 40, () => { g.rotate(a); g.fillStyle = '#a86a2a'; g.beginPath(); g.arc(0, 0, r * 0.7, 0, 7); g.fill(); g.strokeStyle = '#21150d'; g.lineWidth = r * 0.42; for (const s of [0, 2.2, 4.3]) { g.beginPath(); g.arc(0, 0, r, s, s + 1.5); g.stroke(); } }); } }, metal: 0.1, rough: 0.5 },
  candy: { draw: (g) => { fill(g, '#fafafa'); for (const [o, w, c] of [[0, 52, '#d8202e'], [76, 10, '#2f9e58']]) { g.fillStyle = c; for (let i = -5; i < 5; i++) { const x = i * 128 + o; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w, 0); g.lineTo(x + w + S, S); g.lineTo(x + S, S); g.fill(); } } }, metal: 0.2, rough: 0.2 },
  hex: { draw: (g) => { fill(g, '#2a1c08'); for (let y = -1; y < 10; y++) for (let x = -1; x < 9; x++) { const X = x * 64 + (y % 2 ? 32 : 0), Y = y * 56.89, l = g.createLinearGradient(0, Y - 30, 0, Y + 30); l.addColorStop(0, '#ffcf4a'); l.addColorStop(1, '#c47a10'); g.fillStyle = l; g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(X + Math.sin(k * 1.0472) * 32, Y + Math.cos(k * 1.0472) * 32); g.fill(); } }, metal: 0.4, rough: 0.3 },
  marble: { draw: (g) => { fill(g, '#eeeef0'); for (let i = 0; i < 18; i++) glow(g, rnd(S), rnd(S), 120, 'rgba(150,155,170,.22)'); crack(g, 'rgba(90,95,110,.5)', 4, 9); crack(g, 'rgba(120,125,140,.5)', 1.5, 20); crack(g, 'rgba(210,165,70,.8)', 2, 6); }, metal: 0.15, rough: 0.15 },
  waves: { draw: (g) => { fill(g, '#ede4cc'); for (let y = 0; y <= 17; y++) for (let x = 0; x <= 8; x++) for (const [r, c] of [[32, '#1f4f8a'], [27, '#ede4cc'], [22, '#2f6fb0'], [15, '#ede4cc'], [9, '#1f4f8a']]) { g.fillStyle = c; g.beginPath(); g.arc(x * 64 + (y % 2) * 32, y * 32, r, Math.PI, 0); g.fill(); } }, metal: 0.15, rough: 0.35 },
  sunset: { draw: (g) => { const l = g.createLinearGradient(0, 0, 0, S); [['0', '#2a1a5e'], ['.35', '#b8328a'], ['.6', '#ff6a5a'], ['.8', '#ffc04a'], ['1', '#2a1a5e']].forEach(([a, c]) => l.addColorStop(+a, c)); g.fillStyle = l; g.fillRect(0, 0, S, S); for (const x of [128, 384]) { g.fillStyle = '#ffe07a'; g.beginPath(); g.arc(x, 300, 60, 0, 7); g.fill(); g.fillStyle = '#d8456a'; for (let k = 0; k < 5; k++) g.fillRect(x - 64, 300 + k * 13, 128, 3 + k); } g.fillStyle = '#1a0f36'; for (let i = 0; i < 6; i++) { const x = i * 85 + 20; g.fillRect(x, 380, 5, 70); for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + 2 + Math.cos(k * 1.05) * 15, 380 + Math.sin(k * 1.05) * 8, 16, 4, k * 1.05, 0, 7); g.fill(); } } }, metal: 0.4, rough: 0.25, light: 0.35 },
  circuit: { draw: (g) => { fill(g, '#0a3a22'); g.lineWidth = 4; for (let i = 0; i < 70; i++) { let x = Math.floor(rnd(32)) * 16, y = Math.floor(rnd(32)) * 16; const c = pick(['#2fc46a', '#7dffb0', '#1f8a4a']); g.strokeStyle = g.fillStyle = c; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 3; k++) { if (k % 2) y += pick([-48, 48, 32]); else x += pick([-64, 64, 48]); g.lineTo(x, y); } g.stroke(); g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); } for (let i = 0; i < 9; i++) { g.fillStyle = '#11151a'; g.fillRect(rnd(440), rnd(440), 60, 40); } }, metal: 0.3, rough: 0.3, light: 0.4 },
  storm: { draw: (g) => { fill(g, '#141a34'); for (let i = 0; i < 24; i++) glow(g, rnd(S), rnd(S), 110, pick(['rgba(90,110,200,.35)', 'rgba(30,35,70,.7)'])); for (const [w, c] of [[12, 'rgba(120,160,255,.3)'], [5, '#8fb4ff'], [2, '#ffffff']]) { seed = 77; g.strokeStyle = c; g.lineWidth = w; for (let i = 0; i < 9; i++) { let x = rnd(S), y = 0; g.beginPath(); g.moveTo(x, y); while (y < S) g.lineTo(x += rnd(46, -46), y += rnd(60, 20)); g.stroke(); } } }, metal: 0.4, rough: 0.25, light: 0.7 },
  toxic: { draw: (g) => { fill(g, '#1a2410'); for (let i = 0; i < 16; i++) { const x = i * 32 + 16, h = rnd(300, 90); g.fillStyle = '#9be82a'; g.fillRect(x - 17, 0, 34, 60); g.beginPath(); g.roundRect(x - 11, 0, 22, h, 11); g.fill(); g.fillStyle = '#e2ff9a'; g.fillRect(x - 6, 20, 4, h - 40); } for (let i = 0; i < 50; i++) { g.fillStyle = pick(['#9be82a', '#5fa814']); g.beginPath(); g.arc(rnd(S), rnd(S, 250), rnd(11, 3), 0, 7); g.fill(); } }, metal: 0.25, rough: 0.2, light: 0.45 },
  koi: { draw: (g) => { fill(g, '#123a4a'); for (let i = 0; i < 24; i++) { const r = rnd(70, 20); wrap(g, rnd(S), rnd(S), 80, () => { g.strokeStyle = 'rgba(160,220,230,.25)'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }); } for (let i = 0; i < 18; i++) { const a = rnd(6.28), c = pick(['#f0723a', '#ffffff', '#f7b23a']); wrap(g, rnd(S), rnd(S), 70, () => { g.rotate(a); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, 36, 13, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-30, 0); g.lineTo(-58, -15); g.lineTo(-50, 0); g.lineTo(-58, 15); g.fill(); g.fillStyle = '#d8341f'; g.beginPath(); g.ellipse(8, 0, 13, 9, 0, 0, 7); g.fill(); g.fillStyle = '#111'; for (const y of [-5, 5]) { g.beginPath(); g.arc(27, y, 2.4, 0, 7); g.fill(); } }); } }, metal: 0.25, rough: 0.2 },
  ruby: { draw: gem(350), metal: 0.75, rough: 0.08, light: 0.25 },
  emerald: { draw: gem(148), metal: 0.75, rough: 0.08, light: 0.22 },
  holo: { draw: (g) => { const l = g.createLinearGradient(0, 0, S, S); for (let k = 0; k <= 12; k++) l.addColorStop(k / 12, `hsl(${k * 60},85%,72%)`); g.fillStyle = l; g.fillRect(0, 0, S, S); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(255,255,255,${rnd(0.35, 0.05)})`; const x = rnd(S), y = rnd(S), r = rnd(70, 20); g.beginPath(); g.moveTo(x, y); g.lineTo(x + r, y + r * 0.4); g.lineTo(x + r * 0.3, y + r); g.fill(); } }, metal: 0.85, rough: 0.12, light: 0.2 },
  blackgold: { draw: (g) => { fill(g, '#141416'); for (const [w, c] of [[7, '#7a5a18'], [3, '#ffd873']]) { g.strokeStyle = c; g.lineWidth = w; for (let y = 0; y <= 8; y++) for (let x = 0; x <= 8; x++) for (const r of [12, 24]) { g.beginPath(); const X = x * 64 + (y % 2) * 32, Y = y * 64; g.moveTo(X, Y - r); g.lineTo(X + r, Y); g.lineTo(X, Y + r); g.lineTo(X - r, Y); g.closePath(); g.stroke(); } } }, metal: 0.85, rough: 0.2 }
};

// Knives: the picture covers 28 cm, so the blade lies between a fifth and nine tenths of it
const silk = (g, colors, n = 34, size = 130) => { for (let i = 0; i < n; i++) glow(g, rnd(S), rnd(S), rnd(size, size / 3), pick(colors)); };
const swirl = (g, colors, n, w) => { for (let i = 0; i < n; i++) { const x = rnd(S), y = rnd(S), pts = Array.from({ length: 6 }, () => rnd(110, -110)); g.strokeStyle = pick(colors); g.lineWidth = rnd(w, w / 4); g.lineCap = 'round'; wrap(g, x, y, 260, () => { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(pts[0], pts[1], pts[2], pts[3], pts[4] * 1.6, pts[5] * 1.6); g.stroke(); }); } };
const along = (g, stops, lean = 0.18) => { const l = g.createLinearGradient(0, 0, S, S * lean); stops.forEach(([k, c]) => l.addColorStop(k, c)); g.fillStyle = l; g.fillRect(0, 0, S, S); };
const brushed = (g, a = 0.1) => { for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},${rnd(a)})`; g.fillRect(rnd(S), rnd(S), rnd(220, 40), 1); } };
Object.assign(PAINT, {
  k_forest: { draw: camo(['#56663a', '#39482a', '#7f8757', '#2a2f22'], 150), metal: 0.3, rough: 0.5 },
  k_night: { draw: (g) => { fill(g, '#161b2c'); silk(g, ['rgba(60,80,140,.4)', 'rgba(10,12,24,.8)']); brushed(g); }, metal: 0.85, rough: 0.35 },
  k_rust: { draw: (g) => { fill(g, '#8d9096'); silk(g, ['rgba(140,70,25,.75)', 'rgba(90,40,15,.7)', 'rgba(180,100,45,.55)'], 60, 80); for (let i = 0; i < 1600; i++) { g.fillStyle = pick(['rgba(60,28,12,.6)', 'rgba(190,110,50,.5)']); g.fillRect(rnd(S), rnd(S), rnd(4), rnd(4)); } }, metal: 0.6, rough: 0.6 },
  k_blue: { draw: (g) => { fill(g, '#3f5f88'); silk(g, ['rgba(120,160,210,.5)', 'rgba(20,35,70,.6)', 'rgba(150,130,90,.22)'], 40); brushed(g, 0.14); }, metal: 0.95, rough: 0.26 },
  k_ultra: { draw: (g) => { fill(g, '#4a23a0'); silk(g, ['rgba(140,80,255,.6)', 'rgba(20,8,50,.7)', 'rgba(220,120,255,.3)'], 40); brushed(g); }, metal: 0.8, rough: 0.28 },
  k_damas: { draw: (g) => { fill(g, '#c4c9d0'); for (let y = -4; y < 60; y++) { g.strokeStyle = y % 2 ? 'rgba(60,64,72,.85)' : 'rgba(110,115,124,.8)'; g.lineWidth = rnd(5, 2); g.beginPath(); for (let x = 0; x <= S; x += 8) g.lineTo(x, y * 9 + Math.sin(x / S * Math.PI * 4 + y * 0.35) * 13 + Math.sin(x / S * Math.PI * 14 + y) * 4); g.stroke(); } }, metal: 1, rough: 0.28 },
  k_hard: { draw: (g) => { fill(g, '#b8a27a'); silk(g, ['rgba(40,100,190,.85)', 'rgba(30,60,140,.8)', 'rgba(110,70,150,.6)', 'rgba(220,180,90,.7)', 'rgba(90,170,210,.6)'], 70, 75); brushed(g, 0.08); }, metal: 1, rough: 0.2 },
  k_web: { draw: (g) => { fill(g, '#8a1220'); silk(g, ['rgba(200,30,50,.5)', 'rgba(50,5,12,.6)']); g.strokeStyle = '#120507'; for (const [x, y] of [[120, 130], [330, 110], [430, 330], [200, 380]]) for (let k = 0; k < 11; k++) { const a = k / 11 * 6.283; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 150, y + Math.sin(a) * 150); g.stroke(); g.lineWidth = 2.2; for (let r = 22; r < 140; r += 24) { const b = a + 0.571, m = a + 0.2856; g.beginPath(); g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.quadraticCurveTo(x + Math.cos(m) * r * 0.8, y + Math.sin(m) * r * 0.8, x + Math.cos(b) * r, y + Math.sin(b) * r); g.stroke(); } } }, metal: 0.75, rough: 0.25 },
  k_slaughter: { draw: (g) => { fill(g, '#c8202c'); for (let i = 0; i < 46; i++) { const c = pick(['#f2d8dc', '#7a0c18', '#e85560', '#ffb0b8']), a = rnd(3); wrap(g, rnd(S), rnd(S), 70, () => { g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(-46, 0); g.quadraticCurveTo(0, -22, 46, 0); g.quadraticCurveTo(0, 13, -46, 0); g.fill(); }); } }, metal: 0.95, rough: 0.16 },
  k_tiger: { draw: (g) => { along(g, [[0, '#ffb62a'], [0.5, '#ffd25a'], [1, '#f08a10']]); g.strokeStyle = 'rgba(150,70,0,.75)'; for (let i = 0; i < 46; i++) { const x = i * 11.4; g.lineWidth = rnd(5, 2); g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= S; y += 16) g.lineTo(x + Math.sin(y / 26 + i * 0.6) * 7, y); g.stroke(); } }, metal: 1, rough: 0.14 },
  k_aqua: { draw: (g) => { along(g, [[0, '#063a52'], [0.5, '#17a8b0'], [1, '#052a48']]); swirl(g, ['rgba(180,255,245,.45)', 'rgba(5,40,70,.6)', 'rgba(60,220,210,.5)'], 40, 12); }, metal: 0.9, rough: 0.16 },
  k_cosmic: { draw: (g) => { fill(g, '#12061f'); silk(g, ['rgba(255,40,130,.7)', 'rgba(90,40,255,.7)', 'rgba(20,120,255,.6)', 'rgba(10,4,20,.8)'], 60, 110); swirl(g, ['rgba(255,150,220,.25)', 'rgba(140,160,255,.3)', 'rgba(5,0,15,.6)'], 40, 10); }, metal: 0.85, rough: 0.12, light: 0.12 },
  k_neon: { draw: (g) => { fill(g, '#0b1418'); g.lineCap = 'round'; for (const [w, c] of [[16, 'rgba(50,240,200,.16)'], [5, '#36f0c8'], [1.6, '#eafffa']]) { g.strokeStyle = c; g.lineWidth = w; for (let y = 0; y < 13; y++) { g.beginPath(); for (let x = 0; x <= 16; x++) g.lineTo(x * 32, y * 40 + (x % 4 < 2 ? 0 : 18)); g.stroke(); } } }, metal: 0.5, rough: 0.3, light: 0.9 },
  k_fade: { draw: (g) => { along(g, [[0, '#f6c944'], [0.22, '#f6c944'], [0.42, '#f0703a'], [0.58, '#e8488c'], [0.76, '#8a4ae0'], [0.92, '#4a7af0'], [1, '#4a7af0']]); brushed(g, 0.07); }, metal: 1, rough: 0.13 },
  k_marble: { draw: (g) => { along(g, [[0, '#e8202c'], [0.3, '#e8202c'], [0.45, '#f6c020'], [0.62, '#e8202c'], [0.8, '#2050e0'], [1, '#1030a0']]); swirl(g, ['rgba(255,200,40,.75)', 'rgba(30,70,230,.7)', 'rgba(230,30,40,.7)', 'rgba(15,10,40,.35)'], 60, 26); }, metal: 0.95, rough: 0.1 },
  k_ruby: { draw: (g) => { fill(g, '#c00a26'); silk(g, ['rgba(255,60,90,.7)', 'rgba(90,0,16,.75)', 'rgba(255,20,60,.5)'], 60, 110); swirl(g, ['rgba(255,170,180,.3)', 'rgba(70,0,12,.55)'], 36, 9); }, metal: 0.8, rough: 0.07, light: 0.2 },
  k_sapphire: { draw: (g) => { fill(g, '#0a30d0'); silk(g, ['rgba(60,140,255,.75)', 'rgba(0,10,90,.75)', 'rgba(20,80,255,.5)'], 60, 110); swirl(g, ['rgba(180,220,255,.35)', 'rgba(0,8,70,.55)'], 36, 9); }, metal: 0.8, rough: 0.07, light: 0.2 },
  k_pearl: { draw: (g) => { fill(g, '#0a0812'); silk(g, ['rgba(110,50,190,.5)', 'rgba(30,70,170,.45)', 'rgba(5,4,10,.85)', 'rgba(170,60,160,.3)'], 60, 110); swirl(g, ['rgba(200,190,255,.28)', 'rgba(0,0,0,.6)'], 40, 8); }, metal: 0.9, rough: 0.06, light: 0.06 },
  k_dragon: { draw: (g) => { along(g, [[0, '#3a1608'], [0.5, '#7a2a0c'], [1, '#2a0e06']]); for (let y = 0; y <= 26; y++) for (let x = 0; x <= 26; x++) { const X = x * 20 + (y % 2) * 10, Y = y * 20, l = g.createRadialGradient(X, Y - 5, 1, X, Y, 14); l.addColorStop(0, '#ffe9a0'); l.addColorStop(0.5, '#d89a28'); l.addColorStop(1, 'rgba(70,28,6,.9)'); g.fillStyle = l; g.beginPath(); g.moveTo(X - 10, Y - 10); g.quadraticCurveTo(X - 10, Y + 6, X, Y + 12); g.quadraticCurveTo(X + 10, Y + 6, X + 10, Y - 10); g.fill(); } }, metal: 1, rough: 0.2 }
});

const maps = {};
const texture = (id) => maps[id] ??= (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  seed = 1 + [...id].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7) % 1e6;
  PAINT[id].draw(cv.getContext('2d'));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3.6, 3.6); // the picture covers 28 cm of the gun
  t.anisotropy = 4;
  return t;
})();

// Puts a skin and gloves on a gun model, or takes them off
export function dressGun(group, skin = '', glove = '', sleeve = 0) {
  const key = `${skin}/${glove}/${sleeve}`;
  if (!group || group.userData.dress === key) return;
  group.userData.dress = key;
  group.traverse(m => {
    if (m.name === 'glove') m.material.color.set(glove ? ITEMS[glove].c : 0x26282d);
    if (m.name === 'sleeve') { m.userData.color ??= m.material.color.getHex(); m.material.color.setHex(sleeve || m.userData.color); }
    if (m.name !== 'gun' && m.name !== 'accent') return;
    const plain = m.userData.plain ??= { mat: m.material, uv: m.geometry.attributes.uv };
    if (!skin) { m.material = plain.mat; m.geometry.setAttribute('uv', plain.uv); return; }
    if (!m.userData.flat) { // painted from the side, in metres, so the pattern runs across all parts
      const p = m.geometry.attributes.position, uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) uv.set([-p.getZ(i), p.getY(i) + p.getX(i) * 0.6], i * 2);
      m.userData.flat = new THREE.BufferAttribute(uv, 2);
    }
    m.geometry.setAttribute('uv', m.userData.flat);
    const o = PAINT[skin], map = texture(skin);
    m.userData.skin ??= new THREE.MeshStandardMaterial();
    Object.assign(m.userData.skin, { map, metalness: o.metal, roughness: o.rough, envMap: plain.mat.envMap, envMapIntensity: 1.1, emissiveMap: o.light ? map : null, emissiveIntensity: o.light || 0 });
    m.userData.skin.emissive.set(o.light ? 0xffffff : 0);
    m.userData.skin.color.set(m.name === 'accent' ? 0xd0d0d0 : 0xffffff);
    m.userData.skin.needsUpdate = true;
    m.material = m.userData.skin;
  });
}
