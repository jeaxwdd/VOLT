import * as THREE from 'three';
import { createKnifeMesh } from './knives.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Guns are drawn as side profiles in metres: `f` = forward from the trigger, `y` = up.
// A profile becomes a solid with bevelled edges, and everything of one material is merged,
// so a whole gun is only four or five draw calls however many parts it has.
const V = (f, y, x = 0) => new THREE.Vector3(x, y, -f);

class Parts {
  constructor() { this.lists = this.whole = {}; this.moving = {}; }

  // Everything after this goes into a part that moves on its own ('mag', 'off' = left hand, 'slide'); without a name: back to the gun
  into(name) { this.lists = name ? this.moving[name] ??= {} : this.whole; return this; }

  put(mat, g) {
    if (g.index) g = g.toNonIndexed();
    (this.lists[mat] ??= []).push(g);
    return this;
  }

  // Closed outline [[f, y], ...]; a point with four numbers is a curve [controlF, controlY, f, y]
  side(mat, pts, w, { b = 0.004, x = 0, hole } = {}) {
    const draw = (path, list) => {
      list.forEach((p, i) => (i === 0 ? path.moveTo(p[0], p[1]) : p.length === 4 ? path.quadraticCurveTo(...p) : path.lineTo(p[0], p[1])));
      path.closePath();
      return path;
    };
    const shape = draw(new THREE.Shape(), pts);
    if (hole) shape.holes.push(draw(new THREE.Path(), hole));
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: w - 2 * b, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: 7
    });
    return this.put(mat, g.translate(0, 0, b - w / 2).rotateY(Math.PI / 2).translate(x, 0, 0));
  }

  box(mat, f0, f1, y0, y1, w, x = 0) {
    return this.put(mat, new THREE.BoxGeometry(w, y1 - y0, f1 - f0).translate(x, (y0 + y1) / 2, -(f0 + f1) / 2));
  }

  // Round part along the barrel; r1 = radius at the front end
  tube(mat, r, f0, f1, y, { r1 = r, x = 0, seg = 18 } = {}) {
    return this.put(mat, new THREE.CylinderGeometry(r1, r, f1 - f0, seg).rotateX(-Math.PI / 2).translate(x, y, -(f0 + f1) / 2));
  }

  // Round limb between two points
  limb(mat, a, b, r) {
    const d = b.clone().sub(a), g = new THREE.CapsuleGeometry(r, d.length(), 4, 10);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    const m = a.clone().add(b).multiplyScalar(0.5);
    return this.put(mat, g.translate(m.x, m.y, m.z));
  }

  // The same small part again and again: rail teeth, grip lines, slide serrations
  row(mat, f0, f1, n, y0, y1, w, x = 0) {
    const step = (f1 - f0) / n;
    for (let i = 0; i < n; i++) this.box(mat, f0 + i * step, f0 + (i + 0.55) * step, y0, y1, w, x);
    return this;
  }

  rail(f0, f1, y, w = 0.021) {
    return this.box('steel', f0, f1, y, y + 0.004, w - 0.005).row('steel', f0, f1, Math.round((f1 - f0) / 0.012), y + 0.004, y + 0.009, w);
  }

  trigger(f0, f1, y0, y1) {
    return this.side('steel', [[f0, y1], [f0 + 0.004, y0 + 0.006], [f0 + 0.012, y0], [f1 - 0.01, y0], [f1, y0 + 0.01], [f1, y1]], 0.012,
      { b: 0.001, hole: [[f0 + 0.004, y1 - 0.001], [f0 + 0.008, y0 + 0.007], [f0 + 0.014, y0 + 0.004], [f1 - 0.012, y0 + 0.004], [f1 - 0.004, y0 + 0.012], [f1 - 0.004, y1 - 0.001]] })
      .side('steel', [[(f0 + f1) / 2 - 0.002, y1], [(f0 + f1) / 2 + 0.006, y1], [(f0 + f1) / 2 + 0.002, (y0 + y1) / 2, (f0 + f1) / 2 + 0.008, y0 + 0.01], [(f0 + f1) / 2 + 0.003, y0 + 0.01]], 0.006, { b: 0.001 });
  }

  // Gloved hands. grip: [f, y] of the middle of the pistol grip; other: [f, y] under the handguard
  hands(grip, other, pistol) {
    const [gf, gy] = grip;
    // right hand: palm behind the grip, fingers around the front to the left side
    this.limb('glove', V(gf - 0.03, gy + 0.03, 0.017), V(gf - 0.042, gy - 0.035, 0.017), 0.02);
    for (let i = 0; i < 3; i++) {
      const y = gy + 0.012 - i * 0.021, f = gf + 0.012 - i * 0.006;
      this.limb('glove', V(f + 0.012, y, 0.018), V(f + 0.014, y - 0.001, -0.012), 0.0105).limb('glove', V(f + 0.012, y - 0.001, -0.02), V(f - 0.018, y - 0.004, -0.023), 0.0098);
    }
    this.limb('glove', V(gf + 0.004, gy + 0.034, 0.022), V(gf + 0.05, gy + 0.038, 0.02), 0.0095); // finger next to the trigger
    this.limb('glove', V(gf - 0.032, gy + 0.042, -0.014), V(gf + 0.008, gy + 0.036, -0.024), 0.0105); // thumb
    this.limb('glove', V(gf - 0.048, gy - 0.012, 0.022), V(gf - 0.09, gy - 0.045, 0.04), 0.026);
    this.limb('sleeve', V(gf - 0.115, gy - 0.062, 0.05), V(gf - 0.36, gy - 0.23, 0.16), 0.04);
    const [of, oy] = other;
    this.into('off');
    if (pistol) { // left hand wraps the right one
      for (let i = 0; i < 3; i++) this.limb('glove', V(of + 0.028 - i * 0.005, oy - i * 0.021, 0.012), V(of + 0.018 - i * 0.005, oy - 0.003 - i * 0.021, -0.034), 0.0112);
      this.limb('glove', V(of - 0.016, oy + 0.012, -0.034), V(of - 0.022, oy - 0.045, -0.032), 0.018);
      this.limb('glove', V(of - 0.012, oy + 0.024, -0.032), V(of + 0.038, oy + 0.03, -0.026), 0.0105);
      this.limb('sleeve', V(of - 0.07, oy - 0.075, -0.05), V(of - 0.28, oy - 0.25, -0.13), 0.04).limb('glove', V(of - 0.025, oy - 0.04, -0.035), V(of - 0.06, oy - 0.068, -0.046), 0.026);
      return this.into();
    }
    this.limb('glove', V(of - 0.03, oy - 0.018, 0.004), V(of + 0.03, oy - 0.018, 0.004), 0.021);
    for (let i = 0; i < 4; i++) this.limb('glove', V(of + 0.034 - i * 0.021, oy - 0.012, 0.02), V(of + 0.036 - i * 0.021, oy + 0.022, 0.03), 0.0102);
    this.limb('glove', V(of - 0.024, oy - 0.008, -0.022), V(of + 0.022, oy + 0.02, -0.031), 0.0115);
    this.limb('glove', V(of - 0.035, oy - 0.03, -0.008), V(of - 0.07, oy - 0.055, -0.026), 0.026);
    return this.limb('sleeve', V(of - 0.1, oy - 0.075, -0.042), V(of - 0.34, oy - 0.27, -0.16), 0.04).into();
  }

  build(group, materials) {
    for (const [name, lists] of Object.entries(this.moving)) {
      const part = new THREE.Group();
      part.name = name;
      part.visible = name !== 'mag' || !this.cylinder; // a revolver's speed loader only shows while reloading
      this.merge(lists, part, materials);
      group.add(part);
    }
    this.merge(this.whole, group, materials);
  }

  merge(lists, group, materials) {
    for (const [name, list] of Object.entries(lists)) {
      const mesh = new THREE.Mesh(mergeGeometries(list), materials[name]);
      mesh.name = name;
      group.add(mesh);
      list.forEach(g => g.dispose());
    }
  }
}

const canvasMap = (w, h, draw) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
let maps = null; // shared by all guns
const textures = () => maps ??= {
  wood: canvasMap(256, 128, (g) => {
    g.fillStyle = '#d8d0c8'; g.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 90; i++) { // long grain
      const y = Math.random() * 128, a = Math.random() * 6, p = Math.random() * 6;
      g.strokeStyle = `rgba(${Math.random() < 0.7 ? '40,18,6' : '255,235,205'},${0.08 + Math.random() * 0.22})`;
      g.lineWidth = 0.6 + Math.random() * 1.8;
      g.beginPath();
      for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x / 256 * Math.PI * 2 + p) * a);
      g.stroke();
    }
  }),
  worn: canvasMap(128, 128, (g) => { // fine speckle and a few scratches
    g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.12})`; g.fillRect(Math.random() * 128, Math.random() * 128, 1.5, 1.5); }
    for (let i = 0; i < 9; i++) {
      g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 0.6; g.beginPath();
      const x = Math.random() * 128, y = Math.random() * 128; g.moveTo(x, y); g.lineTo(x + 8 + Math.random() * 14, y + Math.random() * 5 - 2); g.stroke();
    }
  })
};

const material = (envMap, color, metalness, roughness, map, repeat, env = 0.9) => {
  const m = new THREE.MeshStandardMaterial({ color, metalness, roughness, map, envMap, envMapIntensity: env });
  if (repeat) { m.map = map.clone(); m.map.repeat.set(repeat, repeat); } // profile uv is in metres
  return m;
};

export class WeaponMeshBuilder {
  static createKnife(id) {
    const group = createKnifeMesh(id, Parts, (...a) => material(this.envMap, ...a), textures().worn), flash = new THREE.Group();
    flash.name = 'muzzleFlash'; // empty: a knife has no fire, but it has a front end
    flash.position.set(0, 0, -0.2);
    group.add(flash);
    return group;
  }

  static createWeaponMesh(weaponId, def) {
    const group = new THREE.Group();
    group.name = `weapon_${weaponId}`;
    const { wood, worn } = textures();
    const mat = (...a) => material(this.envMap, ...a);
    const isWood = weaponId === 'ak47';
    const parts = new Parts();
    (BUILD[weaponId] || BUILD.glock)(parts);
    if (parts.cylinder) group.userData.cylinder = parts.cylinder;
    parts.build(group, {
      gun: mat(def.gunColor, weaponId === 'awp' ? 0.1 : 0.75, weaponId === 'awp' ? 0.62 : weaponId === 'deagle' ? 0.24 : weaponId === 'sheriff' ? 0.3 : 0.42, worn, 9),
      accent: isWood ? mat(def.accentColor, 0, 0.5, wood, 5, 0.6) : mat(def.accentColor, 0.3, 0.5, worn, 9, 0.7),
      steel: mat(0x2a2b2f, 0.85, 0.36, worn, 9),
      poly: mat(0x1d1e21, 0.05, 0.68, worn, 9, 0.55),
      glass: mat(0x14202c, 0.9, 0.08, null, 0, 1.4),
      glove: mat(0x26282d, 0, 0.85, worn, 14, 0.45),
      sleeve: mat(0x4a5145, 0, 0.95, worn, 8, 0.4)
    });

    // Muzzle flash
    const flashGroup = new THREE.Group();
    flashGroup.name = 'muzzleFlash';
    flashGroup.visible = false;
    const flashMat = new THREE.MeshBasicMaterial({ color: def.flashColor, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const petals = [0, 1, 2].map(i => new THREE.ConeGeometry(0.035 * def.flashSize, 0.24 * def.flashSize, 4, 1, true).rotateX(-Math.PI / 2).rotateY((i - 1) * 0.5));
    petals.push(new THREE.CircleGeometry(0.07 * def.flashSize, 10));
    flashGroup.add(new THREE.Mesh(mergeGeometries(petals.map(g => g.toNonIndexed())), flashMat));

    // Muzzle tip = front-most point of the model, at barrel height
    const box = new THREE.Box3().setFromObject(group);
    flashGroup.position.set(0, def.muzzleY ?? 0.02, box.min.z - 0.03);
    group.add(flashGroup);
    return group;
  }
}

const BUILD = {
  ak47(p) {
    // receiver, ribbed dust cover, rivets
    p.side('gun', [[-0.115, 0.03], [-0.115, -0.022], [-0.1, -0.034], [0.115, -0.034], [0.14, -0.02], [0.14, 0.03]], 0.034, { b: 0.002 })
      .side('steel', [[-0.113, 0.028], [-0.112, 0.044], [-0.1, 0.053], [0.1, 0.053], [0.108, 0.028]], 0.032, { b: 0.009 });
    for (const f of [-0.07, -0.03, 0.01, 0.05]) p.side('steel', [[f, 0.03], [f, 0.055], [f + 0.012, 0.055], [f + 0.012, 0.03]], 0.0335, { b: 0.008 });
    for (const [f, y] of [[-0.1, 0], [-0.085, -0.02], [0.095, -0.02], [0.12, -0.012], [0.12, 0.012]]) p.box('steel', f - 0.003, f + 0.003, y - 0.003, y + 0.003, 0.036);
    p.box('steel', -0.03, 0.055, 0.012, 0.017, 0.006, 0.019).box('steel', 0.045, 0.052, 0.01, 0.018, 0.03, 0.03); // selector and charging handle
    // rear sight, gas tube, wooden handguard
    p.side('steel', [[0.108, 0.02], [0.108, 0.05], [0.125, 0.062], [0.165, 0.056], [0.175, 0.02]], 0.026, { b: 0.003 }).box('steel', 0.112, 0.118, 0.056, 0.068, 0.02)
      .side('accent', [[0.17, 0.03], [0.17, 0.058], [0.18, 0.064], [0.31, 0.061], [0.32, 0.054], [0.32, 0.03]], 0.034, { b: 0.01 })
      .side('accent', [[0.15, 0.026], [0.15, -0.022], [0.18, -0.032], [0.25, -0.036], [0.32, -0.022], [0.33, 0.0], [0.33, 0.026]], 0.042, { b: 0.011 })
      .side('steel', [[0.325, -0.018], [0.325, 0.055], [0.342, 0.055], [0.342, -0.018]], 0.034, { b: 0.004 })
      .tube('steel', 0.0095, 0.33, 0.43, 0.047).tube('steel', 0.0085, 0.33, 0.58, 0.018).tube('steel', 0.003, 0.33, 0.55, 0.001);
    // gas block, front sight, brake
    p.side('steel', [[0.405, 0.006], [0.41, 0.058], [0.43, 0.058], [0.45, 0.03], [0.45, 0.006]], 0.022, { b: 0.003 })
      .side('steel', [[0.51, 0.006], [0.512, 0.036], [0.522, 0.07], [0.53, 0.07], [0.54, 0.036], [0.545, 0.006]], 0.018, { b: 0.003 }).box('steel', 0.522, 0.528, 0.066, 0.082, 0.004)
      .box('steel', 0.52, 0.53, 0.066, 0.085, 0.003, 0.009).box('steel', 0.52, 0.53, 0.066, 0.085, 0.003, -0.009)
      .tube('steel', 0.0125, 0.565, 0.615, 0.018, { r1: 0.0115 });
    // curved magazine with ribs
    p.into('mag').side('gun', [[0.035, -0.03], [0.1, -0.03], [0.108, -0.1, 0.15, -0.178], [0.1, -0.205], [0.05, -0.13, 0.035, -0.03]], 0.025, { b: 0.004 })
      .side('gun', [[0.058, -0.03], [0.078, -0.03], [0.084, -0.1, 0.13, -0.185], [0.115, -0.193], [0.066, -0.11, 0.058, -0.03]], 0.029, { b: 0.003 })
      .side('steel', [[0.097, -0.2], [0.152, -0.173], [0.156, -0.181], [0.1, -0.21]], 0.029, { b: 0.002 });
    p.into().trigger(-0.045, 0.034, -0.07, -0.032)
      .side('accent', [[-0.082, -0.03], [-0.045, -0.03], [-0.05, -0.07, -0.073, -0.128], [-0.108, -0.122], [-0.1, -0.07, -0.082, -0.03]], 0.03, { b: 0.009 })
      .side('accent', [[-0.11, 0.028], [-0.11, -0.024], [-0.18, -0.045], [-0.335, -0.098], [-0.34, 0.006], [-0.2, 0.02]], 0.034, { b: 0.01 })
      .side('steel', [[-0.333, 0.008], [-0.333, -0.1], [-0.342, -0.1], [-0.347, 0.006]], 0.035, { b: 0.003 })
      .hands([-0.072, -0.07], [0.24, -0.03]);
  },

  m4a1(p) {
    arReceiver(p);
    p.rail(-0.1, 0.12, 0.045).side('steel', [[-0.085, 0.052], [-0.08, 0.078], [-0.06, 0.078], [-0.05, 0.052]], 0.018, { b: 0.002 })
      // ribbed round handguard, front sight tower, long suppressor
      .tube('poly', 0.026, 0.13, 0.31, 0.018, { r1: 0.023 }).tube('steel', 0.028, 0.122, 0.134, 0.018).tube('steel', 0.027, 0.306, 0.318, 0.018);
    for (let f = 0.142; f < 0.3; f += 0.017) p.tube('poly', 0.0285, f, f + 0.009, 0.018, { r1: 0.0275 });
    p.side('steel', [[0.325, 0.01], [0.33, 0.035], [0.352, 0.083], [0.36, 0.083], [0.372, 0.03], [0.372, 0.01]], 0.014, { b: 0.002, hole: [[0.342, 0.035], [0.354, 0.065], [0.362, 0.035]] })
      .tube('steel', 0.009, 0.31, 0.4, 0.018).tube('steel', 0.0205, 0.395, 0.41, 0.018).tube('accent', 0.0195, 0.41, 0.62, 0.018);
    for (const f of [0.43, 0.6]) p.tube('steel', 0.0202, f, f + 0.006, 0.018);
    stanag(p, 'steel');
    p.trigger(-0.045, 0.03, -0.068, -0.034);
    arGrip(p);
    // buffer tube and stock
    p.tube('steel', 0.0135, -0.24, -0.11, 0.014)
      .side('poly', [[-0.165, 0.032], [-0.165, 0.0], [-0.21, -0.012], [-0.3, -0.085], [-0.318, -0.085], [-0.322, 0.034], [-0.2, 0.036]], 0.032, { b: 0.006, hole: [[-0.225, -0.008], [-0.285, -0.055], [-0.29, -0.008]] })
      .hands([-0.07, -0.072], [0.225, -0.012]);
  },

  vandal(p) {
    // angular shell in two tones
    p.side('gun', [[-0.12, 0.03], [-0.12, -0.02], [-0.095, -0.036], [0.1, -0.036], [0.15, -0.018], [0.15, 0.03]], 0.038, { b: 0.004 })
      .side('poly', [[-0.12, 0.028], [-0.1, 0.05], [0.09, 0.05], [0.13, 0.04], [0.135, 0.028]], 0.034, { b: 0.006 })
      .side('accent', [[-0.06, 0.012], [-0.045, 0.022], [0.1, 0.022], [0.115, 0.012]], 0.0395, { b: 0.0015 })
      .side('gun', [[0.14, 0.05], [0.14, -0.026], [0.19, -0.034], [0.31, -0.022], [0.345, 0.0], [0.345, 0.044], [0.3, 0.054]], 0.042, { b: 0.008 })
      .side('accent', [[0.16, -0.01], [0.2, -0.02], [0.3, -0.011], [0.3, -0.004], [0.16, -0.002]], 0.0435, { b: 0.0015 })
      .row('poly', 0.2, 0.32, 5, 0.018, 0.034, 0.0435);
    p.tube('steel', 0.0095, 0.34, 0.53, 0.02).side('steel', [[0.4, 0.008], [0.41, 0.052], [0.425, 0.06], [0.435, 0.052], [0.445, 0.008]], 0.018, { b: 0.003 })
      .side('steel', [[0.5, 0.004], [0.5, 0.036], [0.57, 0.034], [0.58, 0.02], [0.57, 0.006]], 0.028, { b: 0.006 }).row('accent', 0.515, 0.555, 3, 0.012, 0.028, 0.029);
    p.rail(-0.08, 0.08, 0.05);
    holo(p, 0.0, 0.059);
    p.into('mag').side('poly', [[0.035, -0.03], [0.1, -0.03], [0.106, -0.095, 0.14, -0.172], [0.09, -0.196], [0.046, -0.12, 0.035, -0.03]], 0.026, { b: 0.005 })
      .side('accent', [[0.1, -0.182], [0.139, -0.164], [0.143, -0.172], [0.093, -0.198]], 0.0275, { b: 0.002 })
      .into().trigger(-0.045, 0.034, -0.07, -0.034);
    arGrip(p);
    p.side('gun', [[-0.115, 0.03], [-0.115, -0.018], [-0.17, -0.03], [-0.3, -0.09], [-0.325, -0.085], [-0.325, 0.03], [-0.2, 0.038]], 0.034, { b: 0.007, hole: [[-0.19, -0.012], [-0.27, -0.05], [-0.28, -0.006]] })
      .side('accent', [[-0.31, 0.03], [-0.31, -0.088], [-0.332, -0.088], [-0.332, 0.03]], 0.035, { b: 0.004 })
      .hands([-0.07, -0.072], [0.24, -0.026]);
  },

  phantom(p) {
    p.side('gun', [[-0.12, 0.034], [-0.12, -0.02], [-0.1, -0.036], [0.1, -0.036], [0.14, -0.024], [0.14, 0.034]], 0.038, { b: 0.004 })
      .side('poly', [[-0.12, 0.032], [-0.108, 0.048], [0.14, 0.048], [0.14, 0.032]], 0.033, { b: 0.005 })
      .side('accent', [[-0.08, 0.004], [-0.07, 0.011], [0.09, 0.011], [0.1, 0.004]], 0.039, { b: 0.001 })
      // slim shroud that runs into the built-in suppressor
      .side('poly', [[0.135, 0.046], [0.135, -0.022], [0.16, -0.03], [0.32, -0.02], [0.34, -0.008], [0.34, 0.046]], 0.04, { b: 0.01 })
      .row('steel', 0.17, 0.32, 6, 0.012, 0.024, 0.041)
      .side('gun', [[0.335, 0.042], [0.335, -0.004], [0.56, -0.001], [0.565, 0.018], [0.56, 0.038]], 0.038, { b: 0.012 })
      .side('accent', [[0.36, 0.021], [0.36, 0.015], [0.5, 0.015], [0.5, 0.021]], 0.0388, { b: 0.001 }).tube('steel', 0.0165, 0.56, 0.575, 0.019);
    p.rail(-0.1, 0.13, 0.048);
    holo(p, 0.0, 0.057);
    p.into('mag').side('poly', [[0.035, -0.03], [0.095, -0.03], [0.1, -0.1, 0.122, -0.172], [0.066, -0.186], [0.044, -0.11, 0.035, -0.03]], 0.025, { b: 0.005 })
      .into().trigger(-0.045, 0.033, -0.07, -0.034);
    arGrip(p);
    p.tube('steel', 0.012, -0.22, -0.11, 0.014)
      .side('poly', [[-0.17, 0.034], [-0.17, 0.0], [-0.22, -0.016], [-0.29, -0.076], [-0.315, -0.076], [-0.318, 0.034]], 0.032, { b: 0.007 }).side('accent', [[-0.2, 0.026], [-0.2, 0.02], [-0.3, 0.02], [-0.3, 0.026]], 0.0325, { b: 0.001 })
      .hands([-0.07, -0.072], [0.24, -0.022]);
  },

  awp(p) {
    // one-piece chassis with a thumbhole
    p.side('gun', [[0.31, 0.012], [0.31, -0.02], [0.2, -0.04], [0.09, -0.044], [0.0, -0.044], [-0.03, -0.05], [-0.055, -0.115], [-0.098, -0.118], [-0.13, -0.075], [-0.34, -0.11], [-0.36, -0.1], [-0.36, 0.0], [-0.2, 0.012], [-0.13, 0.01]], 0.046,
      { b: 0.01, hole: [[-0.078, -0.022], [-0.09, -0.058], [-0.125, -0.052], [-0.165, -0.034], [-0.15, -0.016]] })
      .side('gun', [[-0.17, 0.008], [-0.17, 0.03], [-0.19, 0.036], [-0.3, 0.036], [-0.31, 0.0]], 0.036, { b: 0.008 })
      .side('poly', [[-0.355, 0.002], [-0.355, -0.105], [-0.378, -0.1], [-0.378, 0.002]], 0.044, { b: 0.006 });
    // action, bolt, fluted barrel, brake
    p.tube('steel', 0.0185, -0.12, 0.2, 0.024).box('steel', -0.02, 0.05, 0.02, 0.036, 0.012, 0.014)
      .into('slide').tube('steel', 0.012, -0.11, 0.0, 0.026).limb('steel', V(-0.085, 0.022, 0.016), V(-0.095, 0.0, 0.05), 0.0045).limb('steel', V(-0.096, -0.003, 0.054), V(-0.097, -0.008, 0.06), 0.009).into()
      .tube('steel', 0.0155, 0.19, 0.76, 0.024, { r1: 0.0105 });
    for (const a of [0, 1, 2, 3, 4, 5]) p.box('poly', 0.33, 0.6, 0.0228, 0.0252, 0.0025, 0).put('poly', new THREE.BoxGeometry(0.003, 0.003, 0.26).translate(0, 0.0128, 0).rotateZ(a * Math.PI / 3).translate(0, 0.024, -0.46));
    p.side('steel', [[0.75, 0.006], [0.75, 0.042], [0.82, 0.04], [0.826, 0.024], [0.82, 0.008]], 0.032, { b: 0.006 }).row('poly', 0.762, 0.812, 3, 0.014, 0.034, 0.033);
    // scope on two rings, with turrets and glass at both ends
    p.rail(-0.1, 0.14, 0.041).tube('poly', 0.0165, -0.09, 0.15, 0.083).tube('poly', 0.0165, 0.14, 0.18, 0.083, { r1: 0.027 }).tube('poly', 0.027, 0.18, 0.225, 0.083)
      .tube('poly', 0.0225, -0.15, -0.09, 0.083, { r1: 0.0165 }).tube('poly', 0.0225, -0.175, -0.15, 0.083)
      .tube('glass', 0.02, -0.1765, -0.175, 0.083).tube('glass', 0.024, 0.225, 0.2265, 0.083)
      .tube('steel', 0.019, -0.045, -0.025, 0.083).tube('steel', 0.019, 0.085, 0.105, 0.083).box('steel', -0.045, -0.025, 0.048, 0.07, 0.018).box('steel', 0.085, 0.105, 0.048, 0.07, 0.018)
      .put('steel', new THREE.CylinderGeometry(0.01, 0.01, 0.02, 12).translate(0, 0.108, -0.03)).put('steel', new THREE.CylinderGeometry(0.01, 0.01, 0.02, 12).rotateZ(Math.PI / 2).translate(0.026, 0.083, -0.03));
    p.into('mag').side('steel', [[0.04, -0.04], [0.115, -0.04], [0.115, -0.092], [0.04, -0.09]], 0.028, { b: 0.004 }).into().trigger(-0.035, 0.036, -0.078, -0.044)
      .hands([-0.07, -0.082], [0.22, -0.034]);
  },

  deagle(p) {
    // big slide, triangular barrel with a rail on top
    p.into('slide').side('gun', [[-0.075, 0.012], [-0.075, 0.05], [-0.06, 0.058], [0.09, 0.058], [0.09, 0.012]], 0.035, { b: 0.005 }).row('steel', -0.068, -0.03, 7, 0.018, 0.05, 0.0358).box('steel', 0.01, 0.065, 0.036, 0.056, 0.0355, 0.0006).box('poly', -0.07, -0.058, 0.057, 0.07, 0.006, 0.009).box('poly', -0.07, -0.058, 0.057, 0.07, 0.006, -0.009).into()
      .side('gun', [[0.088, 0.01], [0.088, 0.058], [0.215, 0.058], [0.222, 0.05], [0.222, 0.018], [0.2, 0.01]], 0.031, { b: 0.009 })
      .box('gun', 0.09, 0.21, 0.056, 0.063, 0.014).row('gun', 0.095, 0.2, 7, 0.062, 0.066, 0.014)
      .side('gun', [[-0.08, 0.014], [-0.085, -0.01], [-0.02, -0.022], [0.06, -0.018], [0.2, -0.008], [0.21, 0.012]], 0.031, { b: 0.004 })
      .tube('poly', 0.0085, 0.2, 0.2235, 0.034).box('poly', 0.2, 0.21, 0.064, 0.075, 0.004)
      .side('steel', [[-0.095, 0.02], [-0.082, 0.042], [-0.074, 0.03], [-0.076, 0.012]], 0.01, { b: 0.002 }).box('steel', -0.05, -0.03, 0.006, 0.012, 0.038);
    p.trigger(-0.012, 0.055, -0.062, -0.016)
      .side('gun', [[-0.072, -0.005], [-0.012, -0.018], [-0.03, -0.07, -0.042, -0.135], [-0.102, -0.128], [-0.09, -0.06, -0.072, -0.005]], 0.03, { b: 0.005 })
      .side('accent', [[-0.07, -0.024], [-0.026, -0.03], [-0.04, -0.075, -0.05, -0.128], [-0.095, -0.122], [-0.085, -0.065, -0.07, -0.024]], 0.037, { b: 0.006 })
      .into('mag').side('steel', [[-0.08, -0.03], [-0.035, -0.035], [-0.048, -0.137], [-0.096, -0.131]], 0.02, { b: 0.003 }).into()
      .hands([-0.055, -0.062], [-0.045, -0.058], true);
  },

  usps(p) {
    pistol(p, 'gun', 'poly', 0.155);
    p.tube('steel', 0.008, 0.15, 0.175, 0.03).tube('poly', 0.0165, 0.172, 0.36, 0.03).tube('steel', 0.017, 0.178, 0.186, 0.03).tube('steel', 0.017, 0.345, 0.352, 0.03)
      .side('steel', [[-0.088, 0.02], [-0.082, 0.038], [-0.07, 0.03], [-0.07, 0.014]], 0.008, { b: 0.002 }).row('poly', 0.07, 0.14, 4, -0.014, -0.004, 0.024);
  },

  glock(p) {
    pistol(p, 'gun', 'accent', 0.15);
    p.tube('steel', 0.0075, 0.14, 0.153, 0.03).box('poly', 0.075, 0.135, -0.016, -0.009, 0.02).row('steel', 0.09, 0.125, 4, 0.018, 0.044, 0.0308);
  },

  // Revolver: the cylinder is a part of its own that turns with every shot and swings out to the left for reloading
  sheriff(p) {
    const f0 = 0.004, f1 = 0.058, y = 0.0245, R = 0.0245;
    p.cylinder = { y, pivot: [-0.017, 0.0035] }; // middle, and the hinge it swings around [x, y]
    // frame with a window for the cylinder, heavy barrel with a vented rib
    p.side('gun', [[-0.062, 0.03], [-0.066, 0.002], [-0.05, -0.016], [0.06, -0.016], [0.078, -0.006], [0.082, 0.058], [-0.03, 0.06], [-0.05, 0.05]], 0.027, { b: 0.004, hole: [[f0 - 0.003, -0.004], [f0 - 0.003, 0.052], [f1 + 0.003, 0.052], [f1 + 0.003, -0.004]] })
      .side('gun', [[0.078, 0.008], [0.078, 0.056], [0.25, 0.056], [0.258, 0.048], [0.258, 0.02], [0.236, 0.006]], 0.028, { b: 0.006 })
      .side('poly', [[0.08, 0.01], [0.08, -0.004], [0.16, -0.004], [0.2, 0.008]], 0.02, { b: 0.004 })
      .side('accent', [[0.1, 0.024], [0.108, 0.03], [0.24, 0.03], [0.24, 0.024]], 0.0288, { b: 0.001 })
      .box('gun', 0.08, 0.25, 0.055, 0.061, 0.011).row('poly', 0.09, 0.24, 6, 0.043, 0.05, 0.0286).row('steel', -0.02, 0.07, 8, 0.0585, 0.0625, 0.012)
      .tube('poly', 0.0088, 0.24, 0.2595, 0.038).side('accent', [[0.232, 0.06], [0.238, 0.073], [0.246, 0.073], [0.25, 0.06]], 0.004, { b: 0.0005 })
      .box('steel', -0.044, -0.034, 0.058, 0.07, 0.005, 0.007).box('steel', -0.044, -0.034, 0.058, 0.07, 0.005, -0.007)
      .side('steel', [[-0.05, 0.03], [-0.066, 0.044], [-0.08, 0.05], [-0.084, 0.042], [-0.07, 0.03], [-0.06, 0.02]], 0.009, { b: 0.002 }) // hammer
      .box('steel', -0.03, -0.012, 0.012, 0.022, 0.004, -0.015);
    p.trigger(-0.014, 0.052, -0.06, -0.014)
      .side('poly', [[-0.066, 0.0], [-0.014, -0.014], [-0.034, -0.055, -0.04, -0.128], [-0.104, -0.122], [-0.094, -0.05, -0.066, 0.0]], 0.034, { b: 0.009 })
      .side('accent', [[-0.066, -0.03], [-0.04, -0.036], [-0.054, -0.07, -0.056, -0.108], [-0.09, -0.104], [-0.082, -0.06, -0.066, -0.03]], 0.0355, { b: 0.002 })
      .side('steel', [[-0.038, -0.126], [-0.039, -0.133], [-0.106, -0.127], [-0.104, -0.12]], 0.03, { b: 0.002 });
    // cylinder: six flutes outside, six rounds behind
    p.into('cyl').tube('gun', R, f0, f1, y, { seg: 30 }).tube('steel', R + 0.0006, f0, f0 + 0.006, y, { seg: 30 }).tube('steel', 0.004, f1, f1 + 0.03, y);
    const around = (i, r) => [Math.sin(i * Math.PI / 3) * r, y + Math.cos(i * Math.PI / 3) * r];
    for (let i = 0; i < 6; i++) {
      const [x, yy] = around(i + 0.5, R - 0.0015), [cx, cy] = around(i, 0.0155);
      p.tube('poly', 0.0046, f0 + 0.018, f1 + 0.0006, yy, { x, seg: 10 }).tube('poly', 0.0056, f1 - 0.002, f1 + 0.0005, cy, { x: cx, seg: 12 });
    }
    const rounds = (f, tip) => { for (let i = 0; i < 6; i++) { const [x, yy] = around(i, 0.0155); p.tube('accent', 0.0058, f, f + 0.0016, yy, { x, seg: 12 }).tube('accent', 0.0051, f, f + 0.03, yy, { x, seg: 12 }); if (tip) p.tube('steel', 0.0049, f + 0.03, f + 0.04, yy, { x, r1: 0.002, seg: 12 }); } };
    p.into('case'); rounds(f0 - 0.0012, false); // what falls out
    p.into('mag'); rounds(f0 - 0.0012, true); p.tube('poly', 0.02, f0 - 0.013, f0 - 0.001, y, { seg: 24 }).tube('steel', 0.008, f0 - 0.022, f0 - 0.013, y); // speed loader
    p.into().hands([-0.055, -0.058], [-0.045, -0.054], true);
  },

  spectre(p) {
    p.side('gun', [[-0.125, 0.044], [-0.125, 0.0], [-0.1, -0.02], [0.03, -0.028], [0.12, -0.028], [0.14, -0.012], [0.2, -0.008], [0.215, 0.006], [0.215, 0.044], [0.2, 0.052], [-0.11, 0.052]], 0.037, { b: 0.006 })
      .side('poly', [[-0.1, 0.05], [-0.09, 0.058], [0.19, 0.058], [0.2, 0.05]], 0.026, { b: 0.003 })
      .side('accent', [[-0.09, 0.012], [-0.08, 0.019], [0.02, 0.019], [0.034, 0.026], [0.2, 0.026], [0.2, 0.02], [0.04, 0.02], [0.026, 0.012]], 0.038, { b: 0.0012 })
      .box('steel', 0.0, 0.06, 0.028, 0.043, 0.0376, 0.001).box('steel', 0.085, 0.1, 0.032, 0.039, 0.016, -0.022).row('poly', 0.125, 0.195, 5, -0.004, 0.012, 0.0378)
      // thick built-in suppressor with cooling slots
      .tube('steel', 0.019, 0.212, 0.224, 0.024, { seg: 24 }).tube('poly', 0.0225, 0.222, 0.385, 0.024, { seg: 24 }).tube('steel', 0.0228, 0.378, 0.39, 0.024, { r1: 0.02, seg: 24 }).tube('glass', 0.008, 0.389, 0.391, 0.024);
    for (const f of [0.24, 0.262, 0.284, 0.306]) p.tube('accent', 0.0229, f, f + 0.004, 0.024, { seg: 24 });
    p.rail(-0.09, 0.17, 0.057, 0.019).box('steel', -0.092, -0.07, 0.062, 0.071, 0.02)
      .side('steel', [[-0.092, 0.07], [-0.087, 0.087], [-0.079, 0.087], [-0.07, 0.07]], 0.0045, { b: 0.0008, x: 0.0085 }).side('steel', [[-0.092, 0.07], [-0.087, 0.087], [-0.079, 0.087], [-0.07, 0.07]], 0.0045, { b: 0.0008, x: -0.0085 }).side('steel', [[0.15, 0.064], [0.155, 0.083], [0.161, 0.083], [0.17, 0.064]], 0.004, { b: 0.0005 }).box('accent', 0.1535, 0.1555, 0.079, 0.083, 0.003);
    // short front grip, magazine in front of the trigger, folding stock
    p.side('poly', [[0.145, -0.01], [0.192, -0.008], [0.186, -0.045, 0.18, -0.078], [0.15, -0.078], [0.142, -0.045, 0.145, -0.01]], 0.027, { b: 0.008 })
      .into('mag').side('poly', [[0.052, -0.02], [0.098, -0.02], [0.102, -0.09, 0.122, -0.158], [0.08, -0.17], [0.058, -0.1, 0.052, -0.02]], 0.022, { b: 0.004 }).side('accent', [[0.079, -0.158], [0.12, -0.146], [0.124, -0.158], [0.081, -0.172]], 0.0232, { b: 0.0015 })
      .into().trigger(-0.04, 0.036, -0.066, -0.026);
    arGrip(p);
    p.tube('steel', 0.006, -0.26, -0.12, 0.03, { x: 0.009 }).tube('steel', 0.006, -0.26, -0.12, 0.03, { x: -0.009 }).box('steel', -0.14, -0.122, 0.0, 0.048, 0.032)
      .side('gun', [[-0.25, 0.046], [-0.25, 0.02], [-0.262, -0.07], [-0.282, -0.07], [-0.282, 0.046]], 0.03, { b: 0.005 }).side('accent', [[-0.281, 0.04], [-0.281, -0.064], [-0.287, -0.064], [-0.287, 0.04]], 0.026, { b: 0.001 })
      .hands([-0.07, -0.072], [0.168, -0.05]);
  },

  mp9(p) {
    p.side('poly', [[-0.12, 0.046], [-0.12, -0.004], [-0.08, -0.02], [0.03, -0.022], [0.09, -0.03], [0.17, -0.026], [0.185, 0.0], [0.185, 0.046], [0.17, 0.054], [-0.105, 0.054]], 0.038, { b: 0.007 })
      .side('gun', [[-0.08, 0.036], [-0.08, 0.022], [0.16, 0.022], [0.16, 0.036]], 0.0395, { b: 0.0015 }).side('accent', [[0.05, 0.012], [0.062, 0.018], [0.17, 0.018], [0.17, 0.012]], 0.0395, { b: 0.001 })
      .box('steel', -0.02, 0.04, 0.03, 0.046, 0.0385, 0.001).rail(-0.1, 0.15, 0.054, 0.02)
      .tube('steel', 0.009, 0.18, 0.25, 0.026).tube('steel', 0.013, 0.205, 0.232, 0.026)
      .box('steel', -0.09, -0.08, 0.06, 0.08, 0.018).box('steel', 0.13, 0.138, 0.06, 0.08, 0.004);
    p.side('poly', [[0.1, -0.024], [0.15, -0.022], [0.146, -0.06, 0.136, -0.098], [0.106, -0.098], [0.098, -0.06, 0.1, -0.024]], 0.028, { b: 0.008 })
      .trigger(-0.02, 0.055, -0.066, -0.02)
      .side('poly', [[-0.078, -0.012], [-0.018, -0.018], [-0.03, -0.06, -0.04, -0.12], [-0.092, -0.114], [-0.086, -0.06, -0.078, -0.012]], 0.031, { b: 0.007 })
      .into('mag').side('steel', [[-0.082, -0.05], [-0.034, -0.05], [-0.058, -0.205], [-0.096, -0.2]], 0.022, { b: 0.003 }).side('accent', [[-0.093, -0.196], [-0.055, -0.202], [-0.057, -0.213], [-0.096, -0.208]], 0.024, { b: 0.002 }).into()
      // folded wire stock along the side
      .box('steel', -0.12, 0.06, 0.044, 0.05, 0.005, 0.023).box('steel', -0.12, -0.112, 0.0, 0.05, 0.005, 0.023).box('steel', -0.135, -0.12, 0.0, 0.046, 0.03)
      .hands([-0.055, -0.062], [0.125, -0.066]);
  }
};

// ---------- shared by several guns ----------
function arReceiver(p) {
  p.side('gun', [[-0.12, 0.046], [-0.12, 0.004], [0.13, 0.004], [0.13, 0.04], [0.12, 0.046]], 0.034, { b: 0.004 })
    .side('gun', [[-0.115, 0.006], [-0.112, -0.02], [-0.085, -0.036], [0.026, -0.036], [0.028, -0.066], [0.098, -0.06], [0.1, -0.016], [0.12, 0.006]], 0.031, { b: 0.003 })
    .side('steel', [[-0.01, 0.034], [-0.01, 0.014], [0.065, 0.014], [0.065, 0.034]], 0.036, { b: 0.001 })
    .box('steel', -0.135, -0.115, 0.032, 0.044, 0.02).box('steel', -0.06, -0.045, -0.012, -0.006, 0.035).tube('steel', 0.006, -0.075, -0.05, 0.026, { x: 0.02 });
  for (const [f, y] of [[-0.1, 0.0], [0.108, -0.002], [-0.02, -0.02]]) p.box('steel', f - 0.003, f + 0.003, y - 0.003, y + 0.003, 0.034);
}

function stanag(p, mat) {
  p.into('mag').side(mat, [[0.036, -0.05], [0.092, -0.05], [0.094, -0.11, 0.112, -0.17], [0.056, -0.18], [0.038, -0.11, 0.036, -0.05]], 0.023, { b: 0.003 })
    .side(mat, [[0.055, -0.06], [0.072, -0.06], [0.074, -0.11, 0.092, -0.168], [0.074, -0.171], [0.057, -0.11, 0.055, -0.06]], 0.0255, { b: 0.0015 })
    .side('poly', [[0.054, -0.174], [0.114, -0.164], [0.116, -0.174], [0.056, -0.185]], 0.026, { b: 0.002 }).into();
}

function arGrip(p) {
  p.side('poly', [[-0.086, -0.03], [-0.044, -0.034], [-0.052, -0.055], [-0.05, -0.066], [-0.062, -0.095, -0.076, -0.134], [-0.114, -0.124], [-0.1, -0.075, -0.086, -0.03]], 0.029, { b: 0.007 });
}

// Open frame: you aim through it
function holo(p, f, y) {
  p.side('poly', [[f - 0.032, y], [f - 0.03, y + 0.013], [f + 0.032, y + 0.013], [f + 0.036, y]], 0.03, { b: 0.003 });
  for (const x of [-0.0155, 0.0155]) p.side('poly', [[f - 0.004, y + 0.01], [f + 0.004, y + 0.044], [f + 0.03, y + 0.044], [f + 0.032, y + 0.01]], 0.003, { b: 0.001, x });
  p.side('poly', [[f + 0.003, y + 0.042], [f + 0.006, y + 0.046], [f + 0.029, y + 0.046], [f + 0.031, y + 0.042]], 0.034, { b: 0.001 });
}

function pistol(p, slide, frame, len) {
  p.into('slide').side(slide, [[-0.075, 0.014], [-0.075, 0.044], [-0.068, 0.049], [len - 0.012, 0.049], [len, 0.042], [len, 0.014]], 0.03, { b: 0.004 })
    .row('steel', -0.068, -0.034, 6, 0.018, 0.044, 0.0308).box('steel', 0.012, 0.055, 0.032, 0.0485, 0.0302, 0.0008)
    .box('steel', -0.066, -0.054, 0.048, 0.057, 0.005, 0.0075).box('steel', -0.066, -0.054, 0.048, 0.057, 0.005, -0.0075).box('steel', len - 0.018, len - 0.01, 0.048, 0.056, 0.004).into()
    .side(frame, [[-0.078, 0.015], [-0.086, 0.004], [-0.07, -0.014], [0.05, -0.016], [len - 0.012, -0.01], [len - 0.006, 0.015]], 0.028, { b: 0.004 })
    .box('steel', -0.02, 0.01, 0.004, 0.01, 0.031)
    .trigger(-0.014, 0.05, -0.054, -0.012)
    .side(frame, [[-0.07, -0.006], [-0.014, -0.012], [-0.03, -0.06, -0.04, -0.118], [-0.092, -0.112], [-0.084, -0.055, -0.07, -0.006]], 0.03, { b: 0.007 })
    .into('mag').side('steel', [[-0.092, -0.11], [-0.039, -0.116], [-0.04, -0.124], [-0.095, -0.118]], 0.029, { b: 0.002 }).side('steel', [[-0.075, -0.03], [-0.032, -0.035], [-0.045, -0.115], [-0.088, -0.109]], 0.019, { b: 0.003 }).into()
    .hands([-0.055, -0.056], [-0.045, -0.052], true);
}
