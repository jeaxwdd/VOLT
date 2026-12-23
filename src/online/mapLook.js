// How the arenas look: details on the plain boxes, sunlight with shadows, and a sky.
// Players and bullets only know the plain boxes. Everything here is worked out once when a map is
// loaded and ends up in one mesh, so it costs next to nothing while playing.
import * as THREE from 'three';

const SUN = new THREE.Vector3(0.5, 0.78, 0.38).normalize();
const WARM = [0.56, 0.52, 0.44], SKYLIGHT = [0.53, 0.56, 0.62]; // light of the sun and of the sky
const BLUE = 0x3f7fd0, RED = 0xd0503f;

const mix = (hex, to, k) => new THREE.Color(hex).lerp(new THREE.Color(to), k).getHex();
const dark = (hex, k = 0.35) => mix(hex, 0x0c0e12, k), light = (hex, k = 0.25) => mix(hex, 0xffffff, k);

// ---------- details ----------
// They stick out 4 cm at most, so what you see is still what stops you
export function details(map) {
  const out = [], t = (x0, x1, y0, y1, z0, z1, c, more) => out.push({ x0, x1, y0, y1, z0, z1, c, trim: true, ...more });
  const w = Math.max(...map.boxes.filter(b => !b.glass).map(b => b.x1));
  for (const b of map.boxes) {
    const sx = b.x1 - b.x0, sy = b.y1 - b.y0, sz = b.z1 - b.z0, long = Math.max(sx, sz), thin = Math.min(sx, sz), cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    if (b.glass || b.pad || b.y0 < -0.7 && b.y1 <= 0) continue;
    const alongX = sx > sz, p = 0.035;
    // a strip all the way around the box
    const belt = (y0, y1, c, out = p, more) => t(b.x0 - out, b.x1 + out, y0, y1, b.z0 - out, b.z1 + out, c, more);
    if (sy >= 4.5 && long >= 11 && thin <= 1.01) { // outer wall, seen from inside
      const s = alongX ? -Math.sign(cz) : -Math.sign(cx), face = alongX ? (s > 0 ? b.z1 : b.z0) : (s > 0 ? b.x1 : b.x0);
      const on = (a0, a1, y0, y1, out, c, more) => (alongX ? t(a0, a1, y0, y1, Math.min(face, face + s * out), Math.max(face, face + s * out), c, more) : t(Math.min(face, face + s * out), Math.max(face, face + s * out), y0, y1, a0, a1, c, more));
      const a0 = alongX ? b.x0 : b.z0, a1 = alongX ? b.x1 : b.z1, n = Math.round((a1 - a0) / 5), step = (a1 - a0) / n;
      on(a0, a1, b.y0, b.y0 + 0.4, 0.04, dark(b.c, 0.55));
      on(a0, a1, b.y1 - 0.5, b.y1, 0.04, dark(b.c, 0.4));
      for (let i = 0; i <= n; i++) on(a0 + i * step - 0.3, a0 + i * step + 0.3, b.y0 + 0.4, b.y1 - 0.5, 0.035, dark(b.c, 0.2));
      // Left half blue, right half red: you always know which side you are on
      for (const [q0, q1, c] of alongX ? [[a0, 0, BLUE], [0, a1, RED]] : [[a0, a1, cx < 0 ? BLUE : RED]]) { on(q0, q1, b.y1 - 0.62, b.y1 - 0.54, 0.05, light(c, 0.35), { glow: true }); on(q0, q1, b.y0 + 0.44, b.y0 + 0.56, 0.038, c); }
      continue;
    }
    if (sy < 0.55 || b.y0 > 3.4) continue;
    const c = new THREE.Color(b.c), wood = c.r > c.b * 1.5 && c.r < c.g * 2.4;
    if (wood && sy <= 2.1 && long <= 2.4 && thin >= 1.1) { // crate: frame, planks and a mark
      const f = 0.13, o = 0.03, edge = dark(b.c, 0.3);
      belt(b.y0, b.y0 + f, edge, o); belt(b.y1 - f, b.y1 + 0.012, edge, o);
      for (const [x, z] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]]) t(x - (x === b.x0 ? o : f), x + (x === b.x0 ? f : o), b.y0 + f, b.y1 - f, z - (z === b.z0 ? o : f), z + (z === b.z0 ? f : o), edge);
      const rows = Math.max(2, Math.round((sy - 2 * f) / 0.3));
      for (let i = 1; i < rows; i++) { const y = b.y0 + f + (sy - 2 * f) * i / rows; belt(y - 0.012, y + 0.012, dark(b.c, 0.6), 0.004); }
      t(b.x0 + f, b.x1 - f, b.y1, b.y1 + 0.004, b.z0 + f, b.z1 - f, light(b.c, 0.12));
    } else if (sy >= 4.4 && thin >= 5 && long <= 13) { // house: plinth, windows, a door and a roof edge
      belt(b.y0, b.y0 + 0.5, dark(b.c, 0.45), 0.038); belt(b.y1 - 0.3, b.y1 + 0.02, dark(b.c, 0.4), 0.04); belt(b.y1 - 0.42, b.y1 - 0.3, light(b.c, 0.3), 0.03); belt(b.y0 + 2.72, b.y0 + 2.8, light(b.c, 0.25), 0.02);
      for (const [a0, a1, across] of [[b.x0, b.x1, true], [b.z0, b.z1, false]]) {
        const n = Math.max(2, Math.round((a1 - a0) / 2.3)), step = (a1 - a0) / n;
        const on = (q0, q1, y0, y1, out, color) => { // on both opposite faces
          if (across) { t(q0, q1, y0, y1, b.z0 - out, b.z0, color); t(q0, q1, y0, y1, b.z1, b.z1 + out, color); } else { t(b.x0 - out, b.x0, y0, y1, q0, q1, color); t(b.x1, b.x1 + out, y0, y1, q0, q1, color); }
        };
        for (let i = 0; i < n; i++) {
          const m = a0 + (i + 0.5) * step, door = i === (n >> 1);
          if (door) { on(m - 0.62, m + 0.62, b.y0, b.y0 + 2.35, 0.03, light(b.c, 0.35)); on(m - 0.5, m + 0.5, b.y0, b.y0 + 2.23, 0.036, 0x4a3426); on(m + 0.28, m + 0.36, b.y0 + 1.02, b.y0 + 1.1, 0.042, 0xe0b13e); }
          for (const y of door ? [3.1] : [1.05, 3.1]) if (b.y0 + y + 1.2 < b.y1 - 0.42) { on(m - 0.58, m + 0.58, b.y0 + y - 0.08, b.y0 + y + 1.28, 0.028, light(b.c, 0.4)); on(m - 0.48, m + 0.48, b.y0 + y, b.y0 + y + 1.2, 0.034, 0x2b3a48); on(m - 0.03, m + 0.03, b.y0 + y, b.y0 + y + 1.2, 0.04, light(b.c, 0.4)); on(m - 0.66, m + 0.66, b.y0 + y - 0.16, b.y0 + y - 0.08, 0.04, dark(b.c, 0.25)); }
        }
      }
    } else if (sy >= 2.5 && long >= 5) { // container or long wall: ribs between two rails
      const n = Math.round(long / 0.62), step = long / n, metal = Math.max(c.r, c.g, c.b) > Math.min(c.r, c.g, c.b) * 2.4;
      belt(b.y0, b.y0 + 0.16, dark(b.c, 0.45), 0.038); belt(b.y1 - 0.16, b.y1 + 0.01, dark(b.c, 0.3), 0.038);
      if (metal || long >= 8.9) for (let i = 0; i < n; i++) { const q = (alongX ? b.x0 : b.z0) + (i + 0.5) * step, k = step * 0.24; if (alongX) t(q - k, q + k, b.y0 + 0.16, b.y1 - 0.16, b.z0 - 0.026, b.z1 + 0.026, light(b.c, 0.07)); else t(b.x0 - 0.026, b.x1 + 0.026, b.y0 + 0.16, b.y1 - 0.16, q - k, q + k, light(b.c, 0.07)); }
      else belt(b.y0 + 1.25, b.y0 + 1.37, light(b.c, 0.3), 0.02);
    } else if (sy >= 4 && long <= 1.8 && !wood) { // pillar
      belt(b.y0, b.y0 + 0.4, dark(b.c, 0.4), 0.04); belt(b.y0 + 0.4, b.y0 + 0.5, light(b.c, 0.2), 0.025);
      belt(b.y1 - 0.45, b.y1, dark(b.c, 0.3), 0.04); belt(b.y1 - 0.55, b.y1 - 0.45, light(b.c, 0.2), 0.025);
      belt(b.y0 + 2.2, b.y0 + 2.32, cx < 0 ? BLUE : RED, 0.02);
    } else if (thin <= 1.3 && sy <= 4.1) { // cover: a cap on top, a dark foot
      belt(b.y1 - 0.09, b.y1 + 0.01, light(b.c, 0.3), 0.036); belt(b.y0, b.y0 + 0.14, dark(b.c, 0.45), 0.03);
    } else if (long >= 4 && thin >= 2 && sy <= 3.9) { // platform or roof: a painted edge and panels
      const top = b.y1 + 0.006, q = 0.12, paint = 0xe0b13e;
      belt(b.y1 - 0.14, b.y1, dark(b.c, 0.3), 0.03);
      t(b.x0, b.x1, b.y1, top, b.z0, b.z0 + q, paint); t(b.x0, b.x1, b.y1, top, b.z1 - q, b.z1, paint);
      t(b.x0, b.x0 + q, b.y1, top, b.z0 + q, b.z1 - q, paint); t(b.x1 - q, b.x1, b.y1, top, b.z0 + q, b.z1 - q, paint);
    }
  }
  const floor = map.boxes[0];
  if (floor.y1 === 0 && floor.x1 - floor.x0 > 20) { // paint on the floor: middle line and the two home sides
    const hx = floor.x1 - 1, hz = floor.z1 - 1, line = (x0, x1, z0, z1, c) => t(x0, x1, 0, 0.007, z0, z1, c);
    for (let z = -hz + 0.6; z < hz - 0.6; z += 1.6) line(-0.06, 0.06, z, z + 0.9, light(floor.c, 0.35));
    for (const [s, c] of [[-1, BLUE], [1, RED]]) { const a = s * (hx - 4), b = s * (hx - 3.86); line(Math.min(a, b), Math.max(a, b), -hz + 0.1, hz - 0.1, c); }
  }
  return out;
}

// ---------- sunlight, shadow and dark corners, worked out per point ----------
const FACES = [ // axis of the normal, its sign, the two other axes
  ['x', 1, 'z', 'y'], ['x', -1, 'z', 'y'], ['y', 1, 'x', 'z'], ['y', -1, 'x', 'z'], ['z', 1, 'x', 'y'], ['z', -1, 'x', 'y']
];
const free = (list, x, y, z, dx, dy, dz, max) => { // distance to the first box, or max
  let best = max;
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9); // runs a few million times: no arrays, no names
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    let a = (b.x0 - x) * ix, c = (b.x1 - x) * ix, t0 = a < c ? a : c, t1 = a < c ? c : a;
    a = (b.y0 - y) * iy; c = (b.y1 - y) * iy;
    if (a > c) { const s = a; a = c; c = s; }
    if (a > t0) t0 = a; if (c < t1) t1 = c;
    a = (b.z0 - z) * iz; c = (b.z1 - z) * iz;
    if (a > c) { const s = a; a = c; c = s; }
    if (a > t0) t0 = a; if (c < t1) t1 = c;
    if (t0 < 0) t0 = 0;
    if (t0 <= t1 && t0 < best) best = t0;
  }
  return best;
};

// Stops after every row of points, so the work can be spread over many frames
export function* litSteps(boxes, extra, light, all = boxes) { // light: own lamps instead of the sun, all: what throws shadows

  const list = boxes.filter(b => !b.glass), solid = light ? all.filter(b => !b.glass && !b.glow) : list, pos = [], col = [], uv = [], index = [], c = new THREE.Color(), REACH = 2.2;
  const sunny = solid.filter(b => b.y1 > 0); // the floor throws no shadow
  for (const b of [...list, ...extra.filter(b => !b.glass)]) {
    c.setHex(b.c ?? 0xffffff);
    const rough = b.trim || b.glow || b.y1 < -0.5, near = rough ? null : solid.filter(o => o !== b && o.x1 > b.x0 - REACH && o.x0 < b.x1 + REACH && o.y1 > b.y0 - REACH && o.y0 < b.y1 + REACH && o.z1 > b.z0 - REACH && o.z0 < b.z1 + REACH);
    for (const [n, sign, u, v] of FACES) {
      const lu = b[u + 1] - b[u + 0], lv = b[v + 1] - b[v + 0], cell = rough ? 3 : light ? 0.8 : 0.5;
      const nu = Math.min(120, Math.max(1, Math.ceil(lu / cell))), nv = Math.min(120, Math.max(1, Math.ceil(lv / cell)));
      const at = pos.length / 3, nl = sign * SUN[n], p = { x: 0, y: 0, z: 0 }, N = { x: 0, y: 0, z: 0 }, q = {};
      N[n] = sign;
      p[n] = b[n + (sign > 0 ? 1 : 0)];
      if (n === 'y' && sign < 0 && (light ? b.y0 === 0 : b.y0 <= 0)) continue; // nobody looks at a floor from below
      for (let j = 0; j <= nv; j++, yield) for (let i = 0; i <= nu; i++) {
        p[u] = b[u + 0] + lu * i / nu; p[v] = b[v + 0] + lv * j / nv;
        // measured a little inside the face, so a box standing next to it does not swallow the corner
        q[n] = p[n] + sign * 0.03; q[u] = Math.min(b[u + 1] - 0.02, Math.max(b[u + 0] + 0.02, p[u])); q[v] = Math.min(b[v + 1] - 0.02, Math.max(b[v + 0] + 0.02, p[v]));
        const sun = light || b.glow || nl <= 0 ? 0 : free(sunny, q.x, q.y, q.z, SUN.x, SUN.y, SUN.z, 60) < 60 ? 0 : nl;
        let open = 1;
        if (near) {
          let shut = 0;
          for (let k = 0; k < 6; k++) { // six looks around, tilted away from the face
            const a = k * Math.PI / 3 + 0.4, d = {}; d[n] = sign * 0.45; d[u] = Math.cos(a) * 0.89; d[v] = Math.sin(a) * 0.89;
            shut += 1 - free(near, q.x, q.y, q.z, d.x, d.y, d.z, REACH) / REACH;
          }
          open = 1 - 0.62 * shut / 6;
        }
        const up = 0.78 + 0.22 * N.y; // more sky from above
        const L = b.glow ? [1, 1, 1] : light ? light(q, N, up * open, solid) : [0, 1, 2].map(k => SKYLIGHT[k] * up * open + WARM[k] * sun * 1.12);
        pos.push(p.x, p.y, p.z); col.push(c.r * L[0], c.g * L[1], c.b * L[2]); uv.push(p[u] / 4, p[v] / 4);
      }
      // which way around the corners go decides which side is visible
      const flip = n === 'z' ? sign < 0 : sign > 0;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = at + j * (nu + 1) + i, d = a + 1, e = a + nu + 2, f = a + nu + 1;
        if (flip) index.push(a, e, d, a, f, e); else index.push(a, d, e, a, e, f);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
export function litGeometry(...a) { const steps = litSteps(...a); let r; do r = steps.next(); while (!r.done); return r.value; }

// The hall of the Free Room: [x, y, z, colour, reach, throws shadows]
const HALL_LIGHTS = [[0, 7.4, 0, [0.62, 0.54, 0.42], 13, true], ...[-1, 1].flatMap(s => [[s * 16, 8.6, -13, [0.3, 0.28, 0.25], 11], [s * 16, 8.6, 13, [0.3, 0.28, 0.25], 11]]), [0, 8.6, 19, [0.3, 0.27, 0.21], 10], [0, 8.6, -19, [0.3, 0.26, 0.23], 10],
  ...[-16.5, -5.5, 5.5, 16.5].flatMap(x => [[x, 6.6, -29, [0.4, 0.35, 0.3], 9], [x, 6.6, -42, [0.4, 0.33, 0.27], 9]])];
export const hallLight = (lamps) => {
  const list = [...HALL_LIGHTS, ...lamps.map(([x, z]) => [x, 1.85, z, [0.62, 0.46, 0.28], 2.6])];
  let things; // what stands in the hall: walls and roof are never between the lamp and a point in here
  return (q, N, open, solid) => {
    things ??= solid.filter(b => b.y1 > 0.1 && b.y0 < 5 && Math.abs(b.x0 + b.x1) < 41 && Math.abs(b.z0 + b.z1) < 46);
    const inside = q.y > -0.1 && Math.abs(q.z) < 24.6 && Math.abs(q.x) < 22.6;
    const out = [0.6 * open, 0.6 * open, 0.66 * open];
    for (const [x, y, z, c, reach, casts] of list) {
      const dx = x - q.x, dy = y - q.y, dz = z - q.z, d = Math.hypot(dx, dy, dz), k = (N.x * dx + N.y * dy + N.z * dz) / d;
      if (k <= 0 || d > reach * 3 || casts && !inside) continue;
      let l = (0.35 + 0.65 * k) * (0.4 + 0.6 * open) / (1 + (d / reach) ** 2);
      if (casts) { // a ring of light: soft shadows
        let seen = 0;
        for (let i = 0; i < 5; i++) { const a = i * 1.257, ex = dx + Math.cos(a) * 3.4, ez = dz + Math.sin(a) * 3.4; if (free(things, q.x, q.y, q.z, ex, dy, ez, 0.99) >= 0.99) seen++; }
        l *= seen / 5;
      }
      for (let i = 0; i < 3; i++) out[i] += c[i] * l;
    }
    return out;
  };
};

// Boards of wood, 25 cm wide; the picture covers 4 m
export function planks(g) {
  let seed = 5;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, S = 1024, W = 64;
  for (let i = 0; i < S / W; i++) {
    const cut = Math.floor(rnd() * S);
    for (let n = -2; n < 2; n++) { // two boards one behind the other, again and again
      const y0 = cut + n * S / 2, y1 = y0 + S / 2, v = n & 1, l = 226 + ((i * 37 + v * 61) % 29);
      g.fillStyle = `rgb(${l},${l - 3},${l - 8})`; g.fillRect(i * W, y0, W, y1 - y0);
      g.fillStyle = 'rgba(40,20,5,.34)'; g.fillRect(i * W, y0, W, 2);
    }
    for (let k = 0; k < 9; k++) { g.fillStyle = `rgba(60,30,8,${0.03 + rnd() * 0.06})`; g.fillRect(i * W + 3 + rnd() * (W - 8), 0, 1 + rnd() * 2.5, S); }
    g.fillStyle = 'rgba(40,20,5,.34)'; g.fillRect(i * W, 0, 2, S);
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(i * W + 2, 0, 1.5, S);
  }
}

// Concrete with seams every 2 m; the picture covers 4 m
export function concrete(g) {
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, S = 512;
  g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 60; i++) { // stains, drawn on both sides of the border so nothing breaks off
    const x = rnd() * S, y = rnd() * S, r = 30 + rnd() * 90, a = 0.02 + rnd() * 0.045, tone = rnd() < 0.6 ? '0,0,0' : '255,255,255';
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const l = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); l.addColorStop(0, `rgba(${tone},${a})`); l.addColorStop(1, `rgba(${tone},0)`); g.fillStyle = l; g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r); }
  }
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${rnd() < 0.55 ? '0,0,0' : '255,255,255'},${rnd() * 0.07})`; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2); }
  for (const k of [0, S / 2]) {
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(k, 0, 2, S); g.fillRect(0, k, S, 2);
    g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(k + 2, 0, 1.5, S); g.fillRect(0, k + 2, S, 1.5);
    for (const m of [0, S / 2]) for (const [dx, dy] of [[16, 16], [240, 16], [16, 240], [240, 240]]) { g.fillStyle = 'rgba(0,0,0,.16)'; g.beginPath(); g.arc(k + dx, m + dy, 3, 0, 7); g.fill(); }
  }
}

// ---------- sky ----------
// Painted from the one colour a map has: gradient, sun, clouds or stars, and a town or mountains far away
export function paintSky(g, W, H, hex, town) {
  const base = new THREE.Color(hex), day = base.getHSL({}, THREE.SRGBColorSpace).l >= 0.3;
  if (day) base.lerp(new THREE.Color(0x86b4dc), 0.5); // whatever colour the map has: by day the sky stays a sky
  const hsl = base.getHSL({}, THREE.SRGBColorSpace), night = hsl.l < 0.3;
  const css = (h, s, l, a = 1) => `hsla(${(h * 360 + 360) % 360},${Math.min(1, Math.max(0, s)) * 100}%,${Math.min(1, Math.max(0, l)) * 100}%,${a})`;
  let seed = 3 + (hex % 9973);
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, half = H * 0.5;
  const sky = g.createLinearGradient(0, 0, 0, H);
  for (const [at, ds, dl] of night ? [[0, 0.1, -0.06], [0.3, 0.1, 0], [0.48, 0.12, 0.14], [0.505, 0.1, 0.2], [0.53, 0, 0.02], [1, 0, -0.06]] : [[0, 0.1, -0.24], [0.25, 0.06, -0.12], [0.42, 0, 0.02], [0.5, -0.12, 0.14], [0.52, -0.15, 0.02], [0.6, -0.2, -0.14], [1, -0.2, -0.3]]) sky.addColorStop(at, css(hsl.h, hsl.s + ds, hsl.l + dl));
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const spot = (x, y, r, c, flat = 1) => { for (const ox of [-W, 0, W]) { g.save(); g.translate(x + ox, y); g.scale(1, flat); const l = g.createRadialGradient(0, 0, 0, 0, 0, r); l.addColorStop(0, c); l.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = l; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); } };
  const sx = W * ((Math.atan2(SUN.z, -SUN.x) / (Math.PI * 2) + 1) % 1), sy = half * (1 - Math.asin(SUN.y) / (Math.PI / 2));
  if (night) for (let i = 0; i < 700; i++) { const y = Math.pow(rnd(), 1.3) * half * 0.92; g.fillStyle = `rgba(255,255,255,${(0.2 + rnd() * 0.7) * (1 - y / half)})`; const s = rnd() < 0.1 ? 2.2 : 1.2; g.fillRect(rnd() * W, y, s, s); }
  else {
    spot(sx, sy, W * 0.13, 'rgba(255,244,214,0.5)'); spot(sx, sy, W * 0.018, 'rgba(255,255,246,1)');
    for (let i = 0; i < 26; i++) { // clouds: heaps of soft puffs, flat below
      const x = rnd() * W, y = half * (0.42 + rnd() * 0.46), s = (0.4 + (1 - y / half) * 1.6) * W / 34;
      for (let k = 0; k < 16; k++) spot(x + (rnd() - 0.5) * s * 3.4, y - rnd() * s * 0.32, s * (0.35 + rnd() * 0.5), `rgba(255,255,255,${0.05 + rnd() * 0.12})`, 0.42);
    }
  }
  for (const [k, l, high] of [[0, 0.06, 0.075], [1, -0.05, 0.05]]) { // two rows, the far one paler
    g.fillStyle = css(hsl.h, hsl.s * 0.55, (night ? 0.12 : hsl.l) + (night ? -0.03 * k : l), 1);
    g.beginPath(); g.moveTo(0, half * 1.06);
    if (town) for (let x = 0; x < W;) { const w = W * (0.006 + rnd() * 0.014), y = half * (1 - high * (0.25 + rnd() * rnd() * 1.2)); g.lineTo(x, y); g.lineTo(Math.min(W, x + w), y); x += w; }
    else for (let x = 0; x <= W; x += 6) { const a = x / W * Math.PI * 2; g.lineTo(x, half * (1 - high * (0.3 + Math.abs(Math.sin(a * (4 + k) + k * 2)) * 0.6 + Math.sin(a * 11 + k) * 0.18 + Math.sin(a * 27) * 0.09))); }
    g.lineTo(W, half * 1.06); g.fill();
  }
  const haze = g.createLinearGradient(0, half * 0.9, 0, half * 1.12); // the ground far away disappears in the haze
  haze.addColorStop(0, css(hsl.h, hsl.s * 0.8, hsl.l + 0.12, 0)); haze.addColorStop(0.5, css(hsl.h, hsl.s * 0.8, hsl.l + (night ? 0.08 : 0.1), 0.75)); haze.addColorStop(1, css(hsl.h, hsl.s * 0.7, hsl.l - 0.02, 1));
  g.fillStyle = haze; g.fillRect(0, half * 0.9, W, half * 0.22);
  g.fillStyle = css(hsl.h, hsl.s * 0.7, hsl.l - 0.02); g.fillRect(0, half * 1.12, W, H);
}
