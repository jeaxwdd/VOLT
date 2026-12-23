// A small drawing per drill: what the targets do
const dot = (x, y, r = 7, c = 'on') => `<circle class="${c}" cx="${x}" cy="${y}" r="${r}"/>`;
const way = (d) => `<path class="way" d="${d}"/>`;
const ART = {
  gridshot: [0, 1, 2].flatMap(j => [0, 1, 2, 3, 4].map(i => dot(100 + i * 25, 20 + j * 25, 7, [2, 6, 13].includes(j * 5 + i) ? 'on' : 'off'))).join(''),
  spidershot: way('M150 45 226 18M150 45 78 26M150 45 212 74') + dot(150, 45, 9) + dot(226, 18, 6) + dot(78, 26, 6, 'off') + dot(212, 74, 6, 'off'),
  microshot: way('M132 45h-14M182 45h-14M150 27V13M150 77V63') + dot(143, 40, 3.5) + dot(156, 47, 3.5) + dot(149, 54, 3.5, 'off'),
  tracking: way('M62 62C92 4 128 84 160 44S214 12 238 36') + dot(160, 44, 12),
  reflex360: '<ellipse class="way" cx="150" cy="45" rx="78" ry="27"/>' + dot(72, 45, 7) + dot(200, 24, 6, 'off') + dot(214, 60, 8) + dot(118, 70, 6, 'off') + '<path class="me" d="m150 36 7 16-7-4-7 4z"/>',
  strafing: way('M92 28h52M136 21l8 7-8 7M208 62h-52M164 55l-8 7 8 7') + dot(80, 28, 8) + dot(220, 62, 8),
  strafe_tracker: way('M126 45H92M100 37l-8 8 8 8M174 45h34M200 37l8 8-8 8') + dot(150, 20, 8) + '<path class="on" d="M138 32h24l3 22h-7l-2 24h-12l-2-24h-7z"/>'
};
export const drillArt = (id) => `<svg class="drill-art" viewBox="0 0 300 90" aria-hidden="true">${ART[id] || ''}</svg>`;
