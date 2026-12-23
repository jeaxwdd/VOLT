// Knives: models, how they move in the hand, and one inspect animation of its own for each.
import * as THREE from 'three';

const V = (f, y, x = 0) => new THREE.Vector3(x, y, -f); // f = forward, y = up, x = right, in metres
const D = Math.PI / 180;

// A ground blade: flat at the back, thinner towards the edge, polished along the last bit.
// spine and edge are outlines from the guard to the tip, see Parts.side
function blade(p, spine, edge, { t = 0.0048, ridge = 0.45, sharp = 0.84, n = 26 } = {}) {
  const line = (pts) => {
    const path = new THREE.Path();
    pts.forEach((q, i) => (i === 0 ? path.moveTo(q[0], q[1]) : q.length === 4 ? path.quadraticCurveTo(...q) : path.lineTo(q[0], q[1])));
    return path.getSpacedPoints(n);
  };
  const top = line(spine), low = line(edge), body = [], shine = [];
  const at = (i, k, x) => V(top[i].x + (low[i].x - top[i].x) * k, top[i].y + (low[i].y - top[i].y) * k, x * t / 2 * (1 - 0.8 * (i / n) ** 5));
  const quad = (list, a, b, c, d, side) => list.push(...(side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
  for (let i = 0; i < n; i++) {
    for (const s of [1, -1]) {
      const strip = (list, k0, x0, k1, x1) => quad(list, at(i, k0, s * x0), at(i, k1, s * x1), at(i + 1, k1, s * x1), at(i + 1, k0, s * x0), s);
      strip(body, 0, 0.75, ridge, 1);
      strip(body, ridge, 1, sharp, 0.4);
      strip(shine, sharp, 0.4, 1, 0);
    }
    quad(body, at(i, 0, -0.75), at(i, 0, 0.75), at(i + 1, 0, 0.75), at(i + 1, 0, -0.75), 1);
  }
  for (const [mat, list] of [['gun', body], ['edge', shine]]) {
    const g = new THREE.BufferGeometry().setFromPoints(list);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(list.flatMap(v => [-v.z, v.y]), 2));
    g.computeVertexNormals();
    p.put(mat, g);
  }
  return p;
}
const ring = (p, mat, R, r, f, y) => p.put(mat, new THREE.TorusGeometry(R, r, 10, 28).rotateY(Math.PI / 2).translate(0, y, -f));

// body = what sits still in the hand; a = blade that folds; b = second handle of the butterfly
const MODEL = {
  combat(p) {
    blade(p, [[0.058, 0.0155], [0.165, 0.0155], [0.195, 0.004, 0.247, 0.002]], [[0.058, -0.0155], [0.18, -0.0155], [0.224, -0.015, 0.247, 0.002]]);
    p.row('gun', 0.075, 0.135, 7, 0.0145, 0.0195, 0.0032).box('steel', 0.075, 0.165, 0.004, 0.0075, 0.0052)
      .side('accent', [[0.048, -0.027], [0.048, 0.024], [0.053, 0.028], [0.059, 0.024], [0.059, -0.027], [0.053, -0.031]], 0.02, { b: 0.003 })
      .side('grip', [[-0.062, 0.013], [-0.03, 0.0175], [0.01, 0.0145], [0.049, 0.0165], [0.049, -0.015], [0.03, -0.012], [0.012, -0.018], [-0.008, -0.0135], [-0.03, -0.019], [-0.062, -0.0145]], 0.026, { b: 0.008 })
      .row('steel', -0.045, 0.036, 6, -0.0125, 0.0125, 0.0268)
      .side('accent', [[-0.075, 0.012], [-0.062, 0.015], [-0.06, -0.016], [-0.075, -0.014], [-0.08, 0]], 0.024, { b: 0.004 });
  },
  bayonet(p) {
    blade(p, [[0.058, 0.0165], [0.2, 0.0165], [0.222, 0.006, 0.275, 0]], [[0.058, -0.0165], [0.215, -0.0165], [0.25, -0.0155, 0.275, 0]], { t: 0.0056, ridge: 0.38 });
    p.row('gun', 0.09, 0.185, 11, 0.0155, 0.0215, 0.0036).box('steel', 0.07, 0.2, 0.0005, 0.0055, 0.006)
      .side('accent', [[0.047, -0.034], [0.047, 0.026], [0.058, 0.026], [0.058, -0.026], [0.064, -0.036], [0.054, -0.04]], 0.018, { b: 0.003 });
    ring(p, 'accent', 0.0125, 0.0036, 0.0525, 0.0375);
    p.tube('grip', 0.0158, -0.062, 0.047, 0).tube('grip', 0.0172, -0.06, -0.05, 0).tube('grip', 0.0172, 0.032, 0.046, 0);
    for (let i = 0; i < 9; i++) p.tube('steel', 0.0164, -0.044 + i * 0.0082, -0.0412 + i * 0.0082, 0);
    p.side('accent', [[-0.082, 0.013], [-0.062, 0.0165], [-0.062, -0.0165], [-0.082, -0.013]], 0.03, { b: 0.004 }).box('steel', -0.079, -0.066, 0.006, 0.0205, 0.012);
  },
  karambit(p) {
    blade(p, [[0.047, 0.017], [0.07, 0.024], [0.158, 0.036, 0.176, -0.066]], [[0.047, -0.013], [0.064, -0.012], [0.126, -0.004, 0.176, -0.066]], { t: 0.0052, ridge: 0.42, sharp: 0.8, n: 34 });
    p.side('steel', [[0.082, 0.0125], [0.095, 0.0135], [0.108, 0.008], [0.106, 0.0035], [0.094, 0.008], [0.083, 0.0065]], 0.0054, { b: 0.0004 })
      .side('grip', [[-0.06, 0.012], [-0.02, 0.018, 0.03, 0.0165], [0.054, 0.0175], [0.056, -0.0125], [0.034, -0.0195], [0.022, -0.0135, 0.008, -0.0205], [-0.006, -0.0135, -0.02, -0.021], [-0.036, -0.0155, -0.06, -0.0135]], 0.022, { b: 0.006 });
    for (const f of [-0.042, -0.005, 0.036]) p.put('accent', new THREE.CylinderGeometry(0.0042, 0.0042, 0.0236, 14).rotateZ(Math.PI / 2).translate(0, 0.0015, -f));
    p.side('accent', [[0.044, 0.02], [0.056, 0.022], [0.06, -0.0155], [0.048, -0.0175]], 0.0205, { b: 0.003 });
    ring(p, 'accent', 0.0185, 0.0052, -0.079, -0.002);
  },
  butterfly(p, a, b) {
    blade(a, [[-0.002, 0.0125], [0.1, 0.0145], [0.125, 0.0105, 0.16, 0.001]], [[-0.002, -0.0095], [0.09, -0.0135], [0.13, -0.0125, 0.16, 0.001]], { t: 0.0042 });
    a.box('steel', 0.018, 0.092, 0.003, 0.0062, 0.0046);
    for (const y of [0.0075, -0.0075]) a.put('steel', new THREE.CylinderGeometry(0.0036, 0.0036, 0.0165, 14).rotateZ(Math.PI / 2).translate(0, y, 0));
    const half = (q, f, y) => {
      q.side('accent', [[f + 0.006, y + 0.007], [f + 0.006, y - 0.0065], [f - 0.03, y - 0.0068], [f - 0.12, y - 0.008], [f - 0.126, y - 0.003], [f - 0.124, y + 0.0078], [f - 0.05, y + 0.0062]], 0.0145, { b: 0.0022 });
      for (let i = 0; i < 5; i++) q.put('steel', new THREE.CylinderGeometry(0.0038, 0.0038, 0.0152, 14).rotateZ(Math.PI / 2).translate(0, y, -(f - 0.024 - i * 0.0205)));
    };
    half(p, 0.052, 0.0085);
    half(b, 0, 0);
    b.box('steel', -0.13, -0.122, -0.004, 0.016, 0.006);
  },
  tanto(p) {
    blade(p, [[0.056, 0.0135], [0.16, 0.0145, 0.262, 0.0245]], [[0.056, -0.0125], [0.15, -0.012, 0.236, -0.0035], [0.262, 0.0245]], { t: 0.0056, ridge: 0.36, sharp: 0.72 });
    p.put('accent', new THREE.CylinderGeometry(0.0285, 0.0285, 0.0055, 32).rotateX(Math.PI / 2).scale(0.72, 1, 1).translate(0, 0, -0.0515)).box('steel', 0.054, 0.066, -0.0135, 0.0145, 0.0085)
      .side('grip', [[-0.082, 0.0145], [0, 0.0155, 0.048, 0.0155], [0.048, -0.0145], [0, -0.0145, -0.082, -0.0155]], 0.023, { b: 0.008 });
    for (let i = 0; i < 7; i++) for (const s of [1, -1]) p.side('steel', [[-0.078 + i * 0.0175, -s * 0.0145], [-0.0735 + i * 0.0175, -s * 0.0145], [-0.0605 + i * 0.0175, s * 0.0145], [-0.065 + i * 0.0175, s * 0.0145]], 0.0246, { b: 0.0008 });
    p.side('accent', [[-0.09, 0.0155], [-0.078, 0.0165], [-0.078, -0.0165], [-0.09, -0.0165]], 0.025, { b: 0.004 });
  },
  kukri(p) {
    blade(p, [[0.055, 0.0135], [0.12, 0.019], [0.178, 0.024, 0.262, -0.037]], [[0.055, -0.0125], [0.092, -0.002, 0.13, -0.0145], [0.185, -0.057, 0.262, -0.037]], { t: 0.0064, ridge: 0.34, n: 34 });
    p.box('steel', 0.07, 0.14, 0.0085, 0.0112, 0.0062)
      .side('accent', [[0.044, 0.0165], [0.058, 0.0165], [0.058, -0.016], [0.044, -0.0175]], 0.024, { b: 0.003 })
      .side('grip', [[-0.066, 0.018], [-0.03, 0.0125], [0.044, 0.0155], [0.044, -0.0155], [0.02, -0.0165], [-0.03, -0.0145], [-0.066, -0.0225]], 0.025, { b: 0.008 })
      .tube('steel', 0.0158, -0.014, -0.0105, 0).tube('steel', 0.0158, -0.004, -0.0005, 0)
      .side('accent', [[-0.075, 0.018], [-0.066, 0.0195], [-0.064, -0.0235], [-0.073, -0.0225]], 0.026, { b: 0.003 });
    for (const f of [-0.04, 0.022]) p.put('steel', new THREE.CylinderGeometry(0.0034, 0.0034, 0.026, 12).rotateZ(Math.PI / 2).translate(0, 0, -f));
  },
  stiletto(p, a) {
    blade(a, [[-0.004, 0.0085], [0.06, 0.0095], [0.11, 0.008, 0.15, 0]], [[-0.004, -0.0085], [0.07, -0.0098], [0.115, -0.0085, 0.15, 0]], { t: 0.0044, ridge: 0.5, sharp: 0.88 });
    a.box('steel', 0.012, 0.085, -0.0012, 0.0016, 0.0049);
    p.side('grip', [[-0.05, 0.0135], [0, 0.0155, 0.026, 0.0125], [0.026, -0.0125], [0, -0.0165, -0.05, -0.0135]], 0.0195, { b: 0.005 })
      .side('accent', [[0.025, 0.013], [0.05, 0.0125], [0.054, 0.0215], [0.0595, 0.0215], [0.0595, -0.0215], [0.054, -0.0215], [0.05, -0.0125], [0.025, -0.013]], 0.02, { b: 0.003 })
      .side('accent', [[-0.084, 0.0085], [-0.05, 0.014], [-0.05, -0.014], [-0.084, -0.0095], [-0.09, 0]], 0.02, { b: 0.004 });
    p.put('steel', new THREE.CylinderGeometry(0.0038, 0.0038, 0.022, 14).rotateZ(Math.PI / 2).translate(0, 0.004, -0.037));
    for (const f of [-0.042, 0.016]) p.put('steel', new THREE.CylinderGeometry(0.0024, 0.0024, 0.0205, 10).rotateZ(Math.PI / 2).translate(0, 0, -f));
  }
};

// Right hand around the handle, thumb along the top
function hand(p) {
  p.limb('glove', V(-0.044, -0.006, 0.024), V(0.03, -0.006, 0.024), 0.0195).limb('glove', V(-0.04, -0.019, 0.018), V(0.026, -0.019, 0.018), 0.0125);
  for (let i = 0; i < 4; i++) {
    const f = 0.035 - i * 0.0215, r = i === 3 ? 0.0092 : 0.0104;
    p.limb('glove', V(f + 0.002, -0.022, 0.016), V(f, -0.0235, -0.01), r).limb('glove', V(f, -0.0215, -0.0165), V(f - 0.003, 0.002, -0.0215), r * 0.95).limb('glove', V(f - 0.003, 0.004, -0.021), V(f - 0.004, 0.015, -0.0125), r * 0.88);
  }
  p.limb('glove', V(-0.028, 0.012, 0.027), V(0.008, 0.021, 0.0155), 0.0125).limb('glove', V(0.008, 0.021, 0.0155), V(0.036, 0.0215, 0.003), 0.0102);
  p.limb('glove', V(-0.05, -0.012, 0.027), V(-0.088, -0.03, 0.043), 0.0255);
  return p.limb('sleeve', V(-0.112, -0.042, 0.054), V(-0.36, -0.17, 0.2), 0.041);
}

// ---------- how they move ----------
// Every channel is a list of [second, value]. Degrees and centimetres, added to how the knife is held:
// x y z = turn of the whole arm, px py pz = its place; kx ky kz = the knife alone in the hand (kx = head over heels,
// ky = like a propeller, kz = around its own length), kh = thrown up; fa fb = folding parts. Sounds: cue.
// Wind-up, a fast cut right through the middle of the screen, follow-through, and a slow way back
const cut = (time, k) => ({ time, ...k });
const SWEEP = {
  slashA: cut(0.5, { y: [[0, 0], [0.06, -44], [0.1, -20], [0.16, 62], [0.22, 74], [0.5, 0]], z: [[0, 0], [0.06, -24], [0.16, -82], [0.24, -88], [0.5, 0]], x: [[0, 0], [0.06, 20], [0.16, -12], [0.24, -20], [0.5, 0]], px: [[0, 0], [0.06, 9], [0.16, -17], [0.24, -21], [0.5, 0]], py: [[0, 0], [0.06, 7], [0.16, 0], [0.24, -4], [0.5, 0]], pz: [[0, 0], [0.05, 3], [0.13, -11], [0.24, -6], [0.5, 0]], kz: [[0, 0], [0.06, 12], [0.16, -14], [0.5, 0]] }),
  slashB: cut(0.5, { y: [[0, 0], [0.07, 58], [0.11, 40], [0.17, -36], [0.24, -46], [0.5, 0]], z: [[0, 0], [0.07, 56], [0.17, 84], [0.25, 90], [0.5, 0]], x: [[0, 0], [0.07, -6], [0.17, 4], [0.25, 14], [0.5, 0]], px: [[0, 0], [0.07, -17], [0.17, 8], [0.25, 12], [0.5, 0]], py: [[0, 0], [0.07, -2], [0.17, 4], [0.25, 7], [0.5, 0]], pz: [[0, 0], [0.06, 2], [0.14, -11], [0.25, -6], [0.5, 0]], kz: [[0, 0], [0.07, -12], [0.17, 14], [0.5, 0]] }),
  stab: cut(0.95, { y: [[0, 0], [0.16, -10], [0.25, -44], [0.36, -42], [0.95, 0]], x: [[0, 0], [0.16, 30], [0.25, -22], [0.29, -26], [0.36, -20], [0.6, 6], [0.95, 0]], z: [[0, 0], [0.16, -14], [0.25, 32], [0.4, 40], [0.95, 0]], px: [[0, 0], [0.16, 5], [0.25, -12], [0.36, -11], [0.95, 0]], py: [[0, 0], [0.16, 7], [0.25, 5], [0.36, 3], [0.6, -2], [0.95, 0]], pz: [[0, 0], [0.16, 12], [0.24, -25], [0.29, -26], [0.36, -21], [0.95, 0]], kz: [[0, 0], [0.24, 0], [0.42, 55], [0.95, 0]] })
};
// From above, right through the middle
SWEEP.slashC = cut(0.56, { x: [[0, 0], [0.1, 58], [0.13, 52], [0.2, -30], [0.27, -42], [0.56, 0]], y: [[0, 0], [0.1, -34], [0.2, -30], [0.27, -22], [0.56, 0]], z: [[0, 0], [0.1, -8], [0.2, 14], [0.27, 18], [0.56, 0]], px: [[0, 0], [0.1, -2], [0.2, -10], [0.56, 0]], py: [[0, 0], [0.1, 13], [0.2, -4], [0.27, -9], [0.56, 0]], pz: [[0, 0], [0.09, 5], [0.18, -14], [0.27, -9], [0.56, 0]] });
// A quick thrust with the point
const JAB = cut(0.42, { y: [[0, 0], [0.06, -20], [0.12, -46], [0.18, -44], [0.42, 0]], x: [[0, 0], [0.06, 12], [0.12, -17], [0.18, -18], [0.42, 0]], z: [[0, 0], [0.06, -20], [0.12, 14], [0.18, 20], [0.42, 0]], px: [[0, 0], [0.06, 3], [0.12, -11], [0.18, -11], [0.42, 0]], py: [[0, 0], [0.06, 3], [0.12, 4], [0.18, 3], [0.42, 0]], pz: [[0, 0], [0.06, 9], [0.12, -23], [0.17, -22], [0.42, 0]] });
// Bigger or smaller, slower or faster, and something of its own on top
const vary = (clip, { size = 1, slow = 1, ...more } = {}) => ({ time: clip.time * slow, ...Object.fromEntries(Object.entries(clip).filter(([k]) => k !== 'time').map(([k, keys]) => [k, keys.map(([t, v]) => [t * slow, v * size])])), ...more });
// Every knife cuts in its own way: three cuts that follow each other, and the stab
const STYLE = {
  combat: { slashB: vary(JAB, { kz: [[0.05, 0], [0.14, 30], [0.42, 0]] }) },
  bayonet: { slashA: JAB, slashB: vary(SWEEP.slashA, { size: 0.9 }), slashC: vary(JAB, { slow: 1.15, kz: [[0.05, 0], [0.2, 90], [0.48, 0]] }) },
  // the claw tears, then runs once around the finger
  karambit: {
    slashA: vary(SWEEP.slashA, { slow: 1.1, kx: [[0.24, 0], [0.54, -360]] }), slashB: vary(SWEEP.slashB, { slow: 1.1, kx: [[0.24, 0], [0.54, 360]] }),
    slashC: cut(0.6, { x: [[0, 0], [0.09, -46], [0.18, 40], [0.26, 58], [0.6, 0]], y: [[0, 0], [0.09, -8], [0.18, -34], [0.26, -30], [0.6, 0]], z: [[0, 0], [0.09, 20], [0.26, -26], [0.6, 0]], px: [[0, 0], [0.09, -4], [0.2, -12], [0.6, 0]], py: [[0, 0], [0.09, -9], [0.18, 6], [0.26, 11], [0.6, 0]], pz: [[0, 0], [0.09, 4], [0.17, -13], [0.6, 0]], kx: [[0.27, 0], [0.58, -360]] })
  },
  // folds and opens again on the way back
  butterfly: {
    slashA: vary(SWEEP.slashA, { slow: 1.16, fb: [[0.22, 0], [0.34, -190], [0.54, 0]] }), slashB: vary(SWEEP.slashB, { slow: 1.16, fa: [[0.24, 0], [0.38, 180], [0.55, 0]], fb: [[0.24, 0], [0.4, 180], [0.56, 0]] }),
    slashC: vary(SWEEP.slashC, { slow: 1.06, fb: [[0.26, 0], [0.42, -360], [0.43, -360]], kz: [[0.24, 0], [0.56, 360]] })
  },
  tanto: { slashA: vary(SWEEP.slashA, { size: 1.14 }), slashC: vary(SWEEP.slashC, { size: 1.12 }) },
  kukri: { slashA: vary(SWEEP.slashC, { slow: 1.08, size: 1.1 }), slashB: vary(SWEEP.slashB, { slow: 1.1, size: 1.1 }), slashC: vary(SWEEP.slashA, { slow: 1.12, size: 1.16 }) },
  stiletto: { slashA: JAB, slashB: vary(JAB, { slow: 0.95, px: [[0, 0], [0.06, -14], [0.12, -8], [0.18, -8], [0.4, 0]] }), slashC: vary(SWEEP.slashA, { slow: 0.94 }) }
};
// Something to do for the fingers when nothing happens
const IDLE = {
  combat: { time: 1.3, kz: [[0.1, 0], [0.55, 180], [0.75, 180], [1.2, 360]], py: [[0, 0], [0.5, 2], [1.3, 0]] },
  bayonet: { time: 1.4, kx: [[0.35, 0], [0.8, -360]], kh: [[0.33, 0], [0.57, 8], [0.8, 0]], py: [[0, 0], [0.3, -1.4], [0.42, 1.5], [0.8, 1], [0.88, -1], [1.4, 0]] },
  karambit: { time: 1.7, kx: [[0.15, 0], [1.35, -1080]], py: [[0, 0], [0.3, 5], [1.3, 5], [1.7, 0]], x: [[0, 0], [0.3, 8], [1.3, 8], [1.7, 0]] },
  butterfly: { time: 1.7, fb: [[0.1, 0], [0.4, -190], [0.7, -360], [1, -170], [1.4, 0]], fa: [[0.4, 0], [0.7, 180], [1, 180], [1.4, 0]], x: [[0, 0], [0.4, 9], [0.8, 0], [1.1, 9], [1.7, 0]], py: [[0, 0], [0.3, 4], [1.3, 4], [1.7, 0]] },
  tanto: { time: 1.6, kz: [[0.1, 0], [0.6, 60], [1, 60], [1.5, 0]], y: [[0, 0], [0.6, -14], [1, -14], [1.6, 0]], x: [[0, 0], [0.6, 10], [1.6, 0]] },
  kukri: { time: 1.5, kx: [[0.35, 0], [0.95, -360]], kh: [[0.33, 0], [0.64, 12], [0.95, 0]], py: [[0, 0], [0.3, -2], [0.42, 2], [0.95, 1], [1.05, -1.6], [1.5, 0]] },
  stiletto: { time: 1.5, fa: [[0.15, 0], [0.45, 180], [1, 180], [1.07, -8], [1.14, 0]], x: [[0, 0], [0.4, 6], [1.02, 8], [1.08, 1], [1.5, 0]] }
};
// Where the blade starts and ends: the light it leaves in the air runs along here
const EDGE = { combat: [0.08, 0.247, 0.002], bayonet: [0.1, 0.275, 0], karambit: [0.06, 0.176, -0.066], butterfly: [0.03, 0.16, 0], tanto: [0.09, 0.262, 0.024], kukri: [0.1, 0.262, -0.037], stiletto: [0.03, 0.15, 0] };
const RISE = { x: [[0, -58], [0.34, 5], [0.48, 0]], py: [[0, -20], [0.32, 0.8], [0.48, 0]], y: [[0, -20], [0.38, 0]] };
const DRAW = {
  combat: { time: 0.5, ...RISE, cue: [[0.04, 'draw']] },
  bayonet: { time: 0.55, ...RISE, kz: [[0.1, -180], [0.5, 0]], cue: [[0.04, 'draw']] },
  karambit: { time: 0.72, ...RISE, kx: [[0.05, 360], [0.68, 0]], cue: [[0.04, 'draw'], [0.2, 'spin']] },
  butterfly: { time: 0.85, ...RISE, fa: [[0.12, 180], [0.42, 0]], fb: [[0.12, 0], [0.3, 190], [0.5, 190], [0.76, 360]], cue: [[0.14, 'click'], [0.4, 'click'], [0.75, 'clack']] },
  tanto: { time: 0.62, x: [[0, -30], [0.4, 8], [0.62, 0]], y: [[0, 75], [0.45, -6], [0.62, 0]], px: [[0, -16], [0.45, 1], [0.62, 0]], py: [[0, -14], [0.4, 0]], cue: [[0.02, 'draw']] },
  kukri: { time: 0.6, ...RISE, z: [[0, 90], [0.4, -8], [0.6, 0]], cue: [[0.06, 'draw']] },
  stiletto: { time: 0.62, ...RISE, fa: [[0.3, 180], [0.37, -6], [0.44, 0]], cue: [[0.32, 'snap']] }
};
const INSPECT = {
  // both sides, then thrown up once and caught
  combat: { time: 3.7, y: [[0, 0], [0.4, 22], [3.3, 14], [3.7, 0]], z: [[0, 0], [0.4, -22], [1, -30], [1.4, 118], [2.05, 128], [2.4, 0]], x: [[0, 0], [0.4, 8], [2.5, 6], [2.62, -6], [2.75, 10], [3.2, 4], [3.32, -5], [3.7, 0]], px: [[0, 0], [0.4, -7], [3.3, -5], [3.7, 0]], py: [[0, 0], [0.4, 5], [2.5, 4], [2.62, 1], [2.75, 5], [3.22, 5], [3.34, 2], [3.7, 0]], kx: [[2.7, 0], [3.24, -360]], kh: [[2.68, 0], [2.96, 13], [3.24, 0]], cue: [[1.15, 'cloth'], [2.72, 'spin'], [3.24, 'catch']] },
  // held flat like a sample, turned around its own length, the point tested at the end
  bayonet: { time: 3.9, y: [[0, 0], [0.45, 30], [2.7, 26], [2.95, -26], [3.3, -26], [3.9, 0]], x: [[0, 0], [0.45, -20], [2.7, -16], [2.95, 34], [3.3, 32], [3.9, 0]], px: [[0, 0], [0.45, -8], [2.7, -9], [2.95, -7], [3.9, 0]], py: [[0, 0], [0.45, 7], [2.7, 8], [2.95, 2], [3.3, 3], [3.9, 0]], pz: [[0, 0], [0.45, -3], [3.9, 0]], kz: [[0.5, 0], [1.2, 90], [1.55, 100], [2.3, 270], [2.62, 360]], cue: [[0.5, 'cloth'], [1.6, 'cloth'], [2.8, 'swish']] },
  // around the finger, stopped to show, and back the other way
  karambit: { time: 4.1, y: [[0, 0], [0.35, 16], [3.7, 12], [4.1, 0]], x: [[0, 0], [0.35, 12], [3.7, 10], [4.1, 0]], z: [[0, 0], [0.35, -14], [1.75, -14], [2.05, 60], [2.55, 66], [2.85, -10], [4.1, 0]], px: [[0, 0], [0.35, -7], [3.7, -6], [4.1, 0]], py: [[0, 0], [0.35, 13], [1.7, 13], [2.05, 7], [2.6, 7], [2.85, 13], [3.7, 12], [4.1, 0]], kx: [[0.3, 0], [1.7, -1440], [2.8, -1440], [3.75, -360], [3.8, -360]], cue: [[0.32, 'spin'], [0.66, 'spin'], [1.0, 'spin'], [1.35, 'spin'], [1.72, 'catch'], [2.85, 'spin'], [3.15, 'spin'], [3.45, 'spin'], [3.75, 'catch']] },
  // closed, opened over the hand, closed, opened with a turn
  butterfly: { time: 4.3, y: [[0, 0], [0.3, 14], [3.9, 10], [4.3, 0]], x: [[0, 0], [0.3, 10], [0.6, 2], [0.9, 13], [1.3, 4], [1.8, 14], [2.4, 4], [3, 14], [3.9, 8], [4.3, 0]], px: [[0, 0], [0.3, -6], [3.9, -6], [4.3, 0]], py: [[0, 0], [0.3, 6], [3.9, 6], [4.3, 0]], z: [[0, 0], [1.2, -12], [1.7, 30], [2.4, -20], [3.1, 24], [3.5, -30], [4.3, 0]], fb: [[0.3, 0], [0.55, -190], [0.8, -180], [1.05, -360], [1.35, -360], [1.6, -170], [1.85, -360], [2.15, -360], [2.4, -180], [2.75, 0], [3.0, -190], [3.3, 0]], fa: [[0.55, 0], [0.8, 180], [1.1, 180], [1.4, 0], [1.6, 0], [1.88, 180], [2.15, 180], [2.45, 0], [2.7, 180], [3.05, 0]], kz: [[2.1, 0], [2.7, 360]], cue: [[0.35, 'click'], [0.78, 'clack'], [1.12, 'click'], [1.4, 'clack'], [1.86, 'clack'], [2.2, 'spin'], [2.44, 'click'], [2.72, 'click'], [3.3, 'clack']] },
  // upright before the face, the light runs along it, then a cut in a figure of eight
  tanto: { time: 4.2, x: [[0, 0], [0.55, 38], [2.2, 42], [2.55, 0], [2.8, 20], [3.1, -12], [3.4, 16], [4.2, 0]], y: [[0, 0], [0.55, -24], [1.3, -4], [2.2, -30], [2.5, 48], [2.8, -20], [3.1, 44], [3.4, -8], [4.2, 0]], z: [[0, 0], [2.25, 0], [2.5, -70], [2.8, 60], [3.1, -66], [3.4, 20], [4.2, 0]], px: [[0, 0], [0.55, -8], [2.2, -8], [2.5, -14], [2.8, 1], [3.1, -13], [3.4, -3], [4.2, 0]], py: [[0, 0], [0.55, 2], [2.2, 3], [2.5, 4], [2.8, 6], [3.1, 2], [4.2, 0]], pz: [[0, 0], [0.55, -4], [4.2, 0]], kz: [[0.6, 0], [1.3, 45], [2.1, -40], [2.3, 0]], cue: [[0.7, 'ring'], [2.36, 'swish'], [2.66, 'swish'], [2.96, 'swish']] },
  // heavy: thrown so that it turns like a propeller, twice
  kukri: { time: 3.6, y: [[0, 0], [0.4, 20], [3.2, 12], [3.6, 0]], z: [[0, 0], [0.4, -30], [1, -34], [1.25, -72], [2.75, -72], [3.1, 10], [3.6, 0]], x: [[0, 0], [0.4, 6], [1.2, 2], [1.3, -10], [1.45, 8], [2.05, 0], [2.17, -9], [2.75, 2], [3.6, 0]], px: [[0, 0], [0.4, -7], [3.2, -6], [3.6, 0]], py: [[0, 0], [0.4, 5], [1.3, 0], [1.42, 5], [2.05, 4], [2.17, 0], [2.7, 4], [3.6, 0]], kx: [[1.36, 0], [2.08, -720]], kh: [[1.36, 0], [1.72, 17], [2.08, 0]], cue: [[0.5, 'cloth'], [1.38, 'spin'], [1.7, 'spin'], [2.08, 'catch'], [2.9, 'swish']] },
  // folded away, twirled, and out it jumps again
  stiletto: { time: 3.5, y: [[0, 0], [0.35, 18], [3.1, 14], [3.5, 0]], x: [[0, 0], [0.35, 8], [1.86, 10], [1.92, 2], [2.05, 12], [3.5, 0]], z: [[0, 0], [0.35, -20], [2.2, -20], [2.55, 70], [2.95, 76], [3.3, 0]], px: [[0, 0], [0.35, -6], [3.1, -6], [3.5, 0]], py: [[0, 0], [0.35, 6], [3.1, 5], [3.5, 0]], fa: [[0.45, 0], [0.85, 180], [1.88, 180], [1.95, -8], [2.02, 0]], kx: [[1.0, 0], [1.7, 720]], cue: [[0.84, 'clack'], [1.02, 'spin'], [1.35, 'spin'], [1.7, 'catch'], [1.9, 'snap']] }
};
const CHANNELS = ['x', 'y', 'z', 'px', 'py', 'pz', 'kx', 'ky', 'kz', 'kh', 'fa', 'fb'], TURNS = new Set(['x', 'y', 'z', 'kx', 'ky', 'kz', 'fa', 'fb']);

// Value of a channel at a time: one flowing curve through all marks. It slows down only where the
// movement turns around or rests, and never swings past a mark
export function valueAt(keys, t) {
  if (!keys) return 0;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t > keys[i][0]) continue;
    const [t0, a] = keys[i - 1], [t1, b] = keys[i], len = t1 - t0, k = (t - t0) / len, slope = (b - a) / len;
    if (Math.abs(b - a) > 300) return a + (b - a) * k * (1.35 - 0.35 * k); // spins start at full speed
    const pass = (j) => { // speed at a mark in between
      const p = keys[j - 1], q = keys[j], r = keys[j + 1];
      if (!p || !r) return 0;
      const u = (q[1] - p[1]) / (q[0] - p[0]), v = (r[1] - q[1]) / (r[0] - q[0]);
      return u * v > 0 ? 2 * u * v / (u + v) : 0;
    };
    const k2 = k * k, k3 = k2 * k;
    return a * (2 * k3 - 3 * k2 + 1) + b * (3 * k2 - 2 * k3) + len * (pass(i - 1) * (k3 - 2 * k2 + k) + pass(i) * (k3 - k2));
  }
  return keys.at(-1)[1];
}

// grip = colour of the handle, hold = how it lies in the hand at rest
export const KNIVES = {
  combat: { name: 'Combat Knife', grip: 0x23262b, metal: 0.05, hold: [22, 47, -22] },
  bayonet: { name: 'Bayonet', grip: 0x3c4434, metal: 0.05, hold: [20, 44, -20] },
  karambit: { name: 'Karambit', grip: 0x1b1d22, metal: 0.1, hold: [34, 50, -26], pivot: -0.079 },
  butterfly: { name: 'Butterfly Knife', grip: 0x8f969e, metal: 0.9, hold: [26, 48, -24] },
  tanto: { name: 'Tanto', grip: 0x5c1a20, metal: 0.05, hold: [24, 45, -18] },
  kukri: { name: 'Kukri', grip: 0x6b3d1f, metal: 0.05, hold: [28, 48, -24] },
  stiletto: { name: 'Switchblade', grip: 0x7a1220, metal: 0.25, hold: [24, 48, -22] }
};
for (const id in KNIVES) Object.assign(KNIVES[id], { draw: DRAW[id], inspect: INSPECT[id], idle: IDLE[id], edge: EDGE[id], ...SWEEP, ...STYLE[id] });

// The light a fast blade draws in the air: a ribbon behind the real way of its edge, see KnifeHand.trail
const POINTS = 22;
function ribbon() {
  const g = new THREE.BufferGeometry(), index = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(POINTS * 9), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(POINTS * 9), 3));
  for (let i = 0; i < POINTS - 1; i++) for (let j = 0; j < 2; j++) { const p = i * 3 + j; index.push(p, p + 1, p + 4, p, p + 4, p + 3); }
  g.setIndex(index);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.name = 'swoosh';
  m.frustumCulled = false; // always drawn, so its shader is ready before the first cut
  return m;
}

export function createKnifeMesh(id, Parts, mat, worn) {
  const def = KNIVES[id], root = new THREE.Group(), arm = new THREE.Group(), knife = new THREE.Group(), fist = new THREE.Group(), body = new THREE.Group(), a = new THREE.Group(), b = new THREE.Group();
  root.name = 'weapon_knife'; fist.name = 'hand';
  const m = {
    gun: mat(0xaeb4bd, 0.95, 0.24, worn, 9, 1.15), edge: mat(0xe9eef4, 1, 0.13, null, 0, 1.3), accent: mat(0x4a4e56, 0.9, 0.3, worn, 9, 1),
    steel: mat(0x33363c, 0.85, 0.34, worn, 9), grip: mat(def.grip, def.metal, 0.55, worn, 12, 0.7), glove: mat(0x26282d, 0, 0.85, worn, 14, 0.45), sleeve: mat(0x4a5145, 0, 0.95, worn, 8, 0.4)
  };
  const [pb, pa, p2] = [new Parts(), new Parts(), new Parts()];
  MODEL[id](pb, pa, p2);
  pb.build(body, m); pa.build(a, m); p2.build(b, m); hand(new Parts()).build(fist, m);
  const pivot = def.pivot || 0;
  a.position.set(0, 0, -0.052); b.position.set(0, -0.0085, -0.052);
  knife.add(body, a, b);
  for (const g of [body, a, b]) g.position.z += pivot; // turns around the middle of the handle, or around the ring
  knife.position.z = -pivot;
  arm.add(knife, fist);
  const swoosh = ribbon();
  root.add(swoosh);
  arm.rotation.order = 'YXZ';
  root.add(arm);
  root.userData.knife = { id, arm, knife, a, b, pivot, swoosh };
  return root;
}

// Plays the movements of the knife that is in the hand
export class KnifeHand {
  constructor(mesh, sound) {
    Object.assign(this, mesh.userData.knife, { sound, now: {}, from: {}, clip: null, t: 0 });
    this.def = KNIVES[this.id];
    this.update(0);
  }

  play(name) {
    // Starts from wherever the knife is; full turns that are already done do not count
    for (const c of CHANNELS) { const v = this.now[c] || 0; this.from[c] = TURNS.has(c) ? v - Math.round(v / 360) * 360 : v; }
    this.name = name;
    this.clip = this.def[name];
    this.t = 0;
    this.said = 0;
    this.quiet = 0;
    this.blend = name === 'draw' ? 0 : name === 'inspect' || name === 'idle' ? 0.2 : 0.045;
  }
  get inspecting() { return this.name === 'inspect' && !!this.clip; }

  // It met something: stuck for a blink in a body, thrown back by a wall
  hit(wall) { this.stuck = wall ? 0.03 : 0.07; this.jolt = wall ? 1 : 0.35; }

  // The edge now and in the last tenth of a second
  trail(delta) {
    const list = this.way ??= [], cut = this.clip && (this.name.startsWith('slash') || this.name === 'stab') && this.t > 0.05 && this.t < 0.3, [f0, f1, y] = this.def.edge;
    for (const p of list) p.age += delta;
    while (list.length && list[0].age > 0.11) list.shift();
    if (cut && (!list.length || list.at(-1).age > 0.004)) {
      this.arm.updateMatrix(); this.knife.updateMatrix();
      const at = (f, h) => new THREE.Vector3(0, h, -f + this.pivot).applyMatrix4(this.knife.matrix).applyMatrix4(this.arm.matrix);
      list.push({ age: 0, a: at(f0, 0), b: at(f0 + (f1 - f0) * 0.72, y * 0.5), c: at(f1, y) });
    }
    if (!list.length && this.clear) return;
    this.clear = !list.length;
    const g = this.swoosh.geometry, pos = g.attributes.position, col = g.attributes.color;
    for (let i = 0; i < POINTS; i++) {
      const p = list[Math.min(list.length - 1, Math.round(i / (POINTS - 1) * (list.length - 1)))];
      const l = p && list.length > 2 ? Math.max(0, 1 - p.age / 0.11) ** 1.8 * 0.34 : 0;
      [p?.a, p?.b, p?.c].forEach((v, k) => { pos.setXYZ(i * 3 + k, v?.x || 0, v?.y || 0, v?.z || 0); const s = l * [0, 0.45, 1][k]; col.setXYZ(i * 3 + k, s, s, s * 1.08); });
    }
    pos.needsUpdate = col.needsUpdate = true;
  }

  update(delta) {
    if (this.stuck > 0) { this.stuck -= delta; this.t += delta * 0.12; } else this.t += delta;
    this.jolt = (this.jolt || 0) * Math.exp(-delta * 13);
    this.quiet = this.clip || this.busy ? 0 : (this.quiet || 0) + delta;
    if (this.quiet > (this.next ??= 7)) { this.next = 8 + Math.random() * 7; this.play('idle'); }
    this.breath = (this.breath || 0) + delta;
    const c = this.clip, k = c && this.blend ? Math.min(1, this.t / this.blend) : 1, n = this.now;
    for (const ch of CHANNELS) { const v = c ? valueAt(c[ch], this.t) : 0; n[ch] = v * k + (k < 1 ? this.from[ch] * (1 - k) : 0); }
    if (c?.cue) while (this.said < c.cue.length && this.t >= c.cue[this.said][0]) this.sound?.(c.cue[this.said++][1]);
    if (c && this.t >= c.time) this.clip = null;
    const [hx, hy, hz] = this.def.hold, calm = Math.sin(this.breath * 1.7);
    this.arm.rotation.set((hx + n.x + calm * 0.6 + this.jolt * 16) * D, (hy + n.y) * D, (hz + n.z) * D);
    this.arm.position.set(n.px / 100, (n.py + calm * 0.12) / 100, (n.pz + this.jolt * 5) / 100);
    this.knife.rotation.set(n.kx * D, n.ky * D, n.kz * D);
    this.knife.position.y = n.kh / 100;
    this.a.rotation.x = n.fa * D;
    this.b.rotation.x = n.fb * D;
    this.trail(delta);
  }
}

