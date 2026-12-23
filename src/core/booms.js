// What happens where somebody was shot down, made of the same sparks as everything else.
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0), at = (p, y) => p.clone().setY(p.y + y);
const hue = (k) => `hsl(${Math.round(k * 360)}, 100%, 62%)`;
// burst: place, colour, how many, size, seconds, colour spread, direction, how wide, slowest, faster by
const BOOMS = {
  b_confetti: (s, p) => ['#ff5d8f', '#ffd23f', '#4ab8ff', '#7dff9a', '#b57cff', '#ff8a3d'].forEach(c => s.burst(p, c, 11, 0.085, 1.25, 0, UP, 0.75, 2.5, 4.5)),
  b_water: (s, p) => { s.burst(p, '#4ab8ff', 46, 0.12, 0.85, 0.25, UP, 1, 2, 4.5); s.burst(p, '#d8f4ff', 18, 0.07, 0.6, 0, UP, 1.2, 3, 5); },
  b_coins: (s, p) => [0, 0.12, 0.24, 0.36].forEach((t, i) => s.after(t, () => s.burst(p, i % 2 ? '#ffe28a' : '#ffb81f', 15, 0.1, 1.15, 0.1, UP, 0.42, 5, 4))),
  b_toxic: (s, p) => { [0, 0.18, 0.36].forEach((t, i) => s.after(t, () => s.burst(at(p, 0.3 * i), i % 2 ? '#5fa814' : '#9be82a', 20, 0.34, 1.15, 0.2, UP, 0.8, 0.6, 1.6))); s.burst(p, '#e2ff9a', 14, 0.08, 1, 0, UP, 1, 2, 3); },
  b_bolt: (s, p) => { // the same way down three times, flickering
    const way = [p]; for (let y = 2; y <= 16; y += 2) way.push(new THREE.Vector3(p.x + (Math.random() - 0.5) * 1.6, p.y + y, p.z + (Math.random() - 0.5) * 1.6));
    for (const t of [0, 0.07, 0.17]) s.after(t, () => { for (let i = 1; i < way.length; i++) { s.createTracer(way[i], way[i - 1], '#d8e8ff'); s.createTracer(at(way[i], 0.03), at(way[i - 1], 0.03), '#7fb0ff'); } });
    s.burst(p, '#ffffff', 20, 0.3, 0.22, 0, null, 1, 1, 3); s.burst(p, '#8fb8ff', 40, 0.09, 0.7, 0.2, UP, 1, 4, 8);
  },
  b_firework: (s, p) => {
    for (let i = 0; i < 4; i++) s.after(i * 0.07, () => s.burst(at(p, 0.4 + i * 1.05), '#ffd28a', 8, 0.08, 0.35, 0.1, null, 1, 0.5, 1.2));
    s.after(0.3, () => { const top = at(p, 4.4), h = Math.random(); s.burst(top, hue(h), 60, 0.13, 1.15, 0.1, null, 1, 6.5, 0.8); s.burst(top, hue(h + 0.15), 40, 0.1, 0.95, 0.1, null, 1, 3.4, 0.8); s.burst(top, '#ffffff', 12, 0.22, 0.25, 0, null, 1, 1, 2); });
  },
  b_nova: (s, p) => {
    s.burst(p, '#b57cff', 50, 0.1, 0.35, 0.2, null, 1, 0.8, 1.6);
    s.after(0.25, () => { s.burst(p, '#ffffff', 24, 0.42, 0.3, 0, null, 1, 1, 4); s.burst(p, '#e8d8ff', 64, 0.11, 0.8, 0.05, null, 1, 9, 0.6); s.burst(p, '#8a4aff', 64, 0.15, 1, 0.2, null, 1, 5.5, 1); s.burst(p, '#ff5ab8', 44, 0.12, 1.1, 0.2, null, 1, 3, 1); });
  },
  b_rainbow: (s, p) => { for (let i = 0; i < 8; i++) s.after(i * 0.055, () => s.burst(at(p, i * 0.16 - 0.4), hue(i / 8), 26, 0.12, 0.85, 0, null, 1, 4.6, 0.5)); }
};
export const LOUD = new Set(['b_bolt', 'b_firework', 'b_nova']); // these are heard too

export function boom(sparks, id, pos) {
  if (!Object.hasOwn(BOOMS, id) || !sparks.amount(10)) return false;
  BOOMS[id](sparks, new THREE.Vector3(pos.x, pos.y, pos.z));
  return true;
}
