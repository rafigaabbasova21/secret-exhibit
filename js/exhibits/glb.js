import * as THREE from '../three.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';

/**
 * Загружает GLB-модель, ставит её основанием на y = 0, по центру,
 * и масштабирует до заданной высоты (м).
 */
export function loadGLBExhibit(url, { height, rotateY = 0, tweak } = {}) {
  const group = new THREE.Group();
  const ready = new GLTFLoader().loadAsync(url).then((gltf) => {
    const root = gltf.scene;
    root.rotation.y = rotateY;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const k = height / size.y;
    root.scale.setScalar(k);
    root.updateMatrixWorld(true);
    box.setFromObject(root);
    const c = box.getCenter(new THREE.Vector3());
    root.position.set(-c.x, -box.min.y, -c.z);
    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (tweak) tweak(o.material, o);
      }
    });
    group.add(root);
  });
  return { group, ready };
}
