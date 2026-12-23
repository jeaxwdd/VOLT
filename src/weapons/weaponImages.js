// Pictures of guns (Weapons tab) and of things to buy (casino), taken once from the real models.
import * as THREE from 'three';
import { WEAPON_DEFINITIONS } from './WeaponDefinitions.js';
import { KNIVES } from './knives.js';
import { WeaponMeshBuilder } from './WeaponMeshBuilder.js';

export const weaponImages = {}; // weapon id -> data URL

// snap() returns a canvas. from: camera direction in metres, room: free space around the object
export function photoStudio(renderer, W, H) {
  const target = new THREE.WebGLRenderTarget(W, H, { samples: 4 });
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
  const key = new THREE.DirectionalLight(0xffffff, 3.2), rim = new THREE.DirectionalLight(0xbfd4ff, 1.6);
  key.position.set(2, 3, -1); rim.position.set(1, -0.5, 3);
  scene.add(key, rim, new THREE.AmbientLight(0xffffff, 1.3));
  const raw = new Uint8Array(W * H * 4);
  // render targets are linear, a canvas is sRGB
  const curve = Uint8ClampedArray.from({ length: 256 }, (_, i) => 255 * Math.pow(i / 255, 1 / 2.2));
  return {
    snap(object, from = [3, 0.5, -0.35], least = 0.24) {
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      const g = cv.getContext('2d'), img = g.createImageData(W, H);
      const clear = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
      scene.add(object);
      const box = new THREE.Box3().setFromObject(object), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
      const across = Math.max(size.z * Math.abs(from[0]), size.x * Math.abs(from[2])) / Math.hypot(from[0], from[2]);
      const half = Math.max(across / 2 * 1.06, size.y / 2 * 1.1 * W / H, least); // pistols stay smaller than rifles
      camera.left = -half; camera.right = half; camera.top = half * H / W; camera.bottom = -half * H / W;
      camera.updateProjectionMatrix();
      camera.position.set(mid.x + from[0], mid.y + from[1], mid.z + from[2]);
      camera.lookAt(mid);
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(target, 0, 0, W, H, raw);
      renderer.setRenderTarget(null);
      renderer.setClearColor(clear, alpha);
      scene.remove(object);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const a = ((H - 1 - y) * W + x) * 4, b = (y * W + x) * 4, cover = raw[a + 3];
        for (let k = 0; k < 3; k++) img.data[b + k] = cover ? curve[Math.min(255, raw[a + k] * 255 / cover | 0)] : 0;
        img.data[b + 3] = cover;
      }
      g.putImageData(img, 0, 0);
      return cv;
    },
    close() { target.dispose(); }
  };
}

export async function makeWeaponImages(renderer, meshes, onReady) {
  const studio = photoStudio(renderer, 560, 210);
  for (const [id, def] of Object.entries(WEAPON_DEFINITIONS)) {
    await new Promise(requestAnimationFrame); // one gun per frame: the menu never freezes
    const gun = new THREE.Group();
    for (const part of (meshes[id] ??= WeaponMeshBuilder.createWeaponMesh(id, def)).children) {
      if (part.name === 'off' || part.name === 'muzzleFlash' || !part.visible) continue;
      for (const o of part.isMesh ? [part] : part.children) if (o.name !== 'glove' && o.name !== 'sleeve') gun.add(new THREE.Mesh(o.geometry, o.material)); // the magazine and the slide are groups
    }
    weaponImages[id] = studio.snap(gun).toDataURL();
    onReady(id);
  }
  for (const id of Object.keys(KNIVES)) {
    await new Promise(requestAnimationFrame);
    const knife = WeaponMeshBuilder.createKnife(id);
    knife.userData.knife.arm.rotation.set(0, 0, 0);
    knife.userData.knife.arm.children.pop(); // no hand
    knife.userData.knife.swoosh.removeFromParent();
    weaponImages[id] = studio.snap(knife).toDataURL();
    knife.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    onReady(id);
  }
  studio.close();
}
