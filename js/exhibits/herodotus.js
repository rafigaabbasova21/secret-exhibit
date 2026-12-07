import * as THREE from '../three.js';

/**
 * Экспонат №2. Геродот — реальный 3D-скан.
 * Источник: threedscans.com (проект Оливера Ларика) — «Двойная герма Фукидида и Геродота»,
 * гипсовый слепок, Институт классической археологии, Вена (скан 2016 г.).
 * Оставлена половина с портретом Геродота, срез закрыт, сетка упрощена
 * (≈225 тыс. треугольников). Формат файла — см. loadMesh().
 */

const MODEL_URL = new URL('../../assets/models/herodotus.bin', import.meta.url);

async function loadMesh(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Не удалось загрузить модель: ${res.status}`);
  const buf = await res.arrayBuffer();
  const dv = new DataView(buf);
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'MSH1') {
    throw new Error('Неверный формат модели');
  }
  const nv = dv.getUint32(4, true), nt = dv.getUint32(8, true);
  const lo = [0, 1, 2].map((i) => dv.getFloat32(12 + i * 4, true));
  const size = [0, 1, 2].map((i) => dv.getFloat32(24 + i * 4, true));
  const q = new Uint16Array(buf, 36, nv * 3);
  const pos = new Float32Array(nv * 3);
  for (let i = 0; i < nv * 3; i++) {
    const a = i % 3;
    pos[i] = lo[a] + (q[i] / 65535) * size[a];
  }
  const idxOffset = 36 + nv * 6;
  const idx = new Uint32Array(buf.slice(idxOffset, idxOffset + nt * 12));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  // плоский срез сзади (z минимальна) — делаем ровным, без полос
  let zMin = Infinity;
  for (let i = 2; i < pos.length; i += 3) zMin = Math.min(zMin, pos[i]);
  const nrm = g.attributes.normal;
  for (let i = 0; i < nv; i++) {
    if (pos[i * 3 + 2] - zMin < 0.0025) nrm.setXYZ(i, 0, 0, -1);
  }
  return g;
}

export function buildHerodotus(M) {
  const group = new THREE.Group();
  const ready = loadMesh(MODEL_URL).then((geo) => {
    // скан — тонкая оболочка (снизу открыта), поэтому рисуем обе стороны
    const mat = M.marble.clone();
    mat.side = THREE.DoubleSide;
    mat.onBeforeCompile = M.marble.onBeforeCompile;
    mat.customProgramCacheKey = M.marble.customProgramCacheKey;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  return { group, height: 0.6, viewHeight: 0.42, ready };
}
