// Pictures of the guns for the Weapons tab, taken once from the real models.
import * as THREE from 'three';
import { WEAPON_DEFINITIONS } from './WeaponDefinitions.js';
import { WeaponMeshBuilder } from './WeaponMeshBuilder.js';

const W = 560, H = 210;
export const weaponImages = {}; // weapon id -> data URL

export async function makeWeaponImages(renderer, meshes, onReady) {
  const target = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
  const key = new THREE.DirectionalLight(0xffffff, 3.2), rim = new THREE.DirectionalLight(0xbfd4ff, 1.6);
  key.position.set(2, 3, -1); rim.position.set(1, -0.5, 3);
  scene.add(key, rim, new THREE.AmbientLight(0xffffff, 1.3));
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), img = g.createImageData(W, H), raw = new Uint8Array(W * H * 4);
  // render targets are linear, a canvas is sRGB
  const curve = Uint8ClampedArray.from({ length: 256 }, (_, i) => 255 * Math.pow(i / 255, 1 / 2.2));
  const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
  for (const [id, def] of Object.entries(WEAPON_DEFINITIONS)) {
    await new Promise(requestAnimationFrame); // one gun per frame: the menu never freezes
    const gun = (meshes[id] ??= WeaponMeshBuilder.createWeaponMesh(id, def)).clone();
    gun.visible = true;
    gun.position.set(0, 0, 0); gun.rotation.set(0, 0, 0);
    gun.children = gun.children.filter(o => !['glove', 'sleeve', 'muzzleFlash'].includes(o.name));
    scene.add(gun);
    const box = new THREE.Box3().setFromObject(gun), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const half = Math.max(size.z / 2 * 1.06, size.y / 2 * 1.1 * W / H, 0.24); // pistols stay smaller than rifles
    camera.left = -half; camera.right = half; camera.top = half * H / W; camera.bottom = -half * H / W;
    camera.updateProjectionMatrix();
    camera.position.set(3, mid.y + 0.5, mid.z - 0.35);
    camera.lookAt(mid);
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, W, H, raw);
    renderer.setRenderTarget(null);
    renderer.setClearColor(clear, alpha);
    scene.remove(gun);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = ((H - 1 - y) * W + x) * 4, b = (y * W + x) * 4, cover = raw[a + 3];
      for (let k = 0; k < 3; k++) img.data[b + k] = cover ? curve[Math.min(255, raw[a + k] * 255 / cover | 0)] : 0;
      img.data[b + 3] = cover;
    }
    g.putImageData(img, 0, 0);
    weaponImages[id] = cv.toDataURL();
    onReady(id);
  }
  target.dispose();
}
