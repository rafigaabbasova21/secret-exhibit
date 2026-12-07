import * as THREE from '../three.js';
import { smoothShape, relief, mergeGeometries, placed } from '../geo.js';
import { argaliGeo } from './motifs.js';

/**
 * Экспонат №2. Реконструкция сакского бронзового боевого топора:
 * втульчатый литой бронзовый бой с расширяющимся лезвием,
 * обух с фигуркой горного козла (звериный стиль), деревянная рукоять
 * с кожаной обмоткой. Экспонат закреплён вертикально на музейной подставке.
 */
export function buildAxe(M) {
  const group = new THREE.Group();
  const HEAD_Y = 0.585;

  // --- подставка
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.014, 48), M.standMetal);
  base.position.y = 0.007;
  const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.026, 0.05, 32), M.standMetal);
  holder.position.y = 0.039;
  group.add(base, holder);

  // --- деревянная рукоять
  const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.0158, 0.0178, 0.63, 28, 1), M.wood);
  haft.position.y = 0.02 + 0.315;
  group.add(haft);
  const haftTop = new THREE.Mesh(new THREE.SphereGeometry(0.0158, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.wood);
  haftTop.scale.y = 0.45;
  haftTop.position.y = 0.65;
  group.add(haftTop);

  // --- кожаная обмотка (под боем и на хвате)
  const leatherParts = [];
  const wrap = (y0, y1, step) => {
    for (let y = y0; y <= y1; y += step) {
      const t = new THREE.TorusGeometry(0.0172, 0.0026, 8, 32);
      t.rotateX(Math.PI / 2 + 0.12);
      t.translate(0, y, 0);
      leatherParts.push(t);
    }
  };
  wrap(0.505, 0.535, 0.0055);
  wrap(0.11, 0.2, 0.0055);
  const leather = new THREE.Mesh(mergeGeometries(leatherParts), M.leather);
  group.add(leather);

  // --- бронзовый бой
  const bronze = [];
  // втулка с валиками
  const sock = [
    [0.0165, -0.042], [0.0255, -0.042], [0.0285, -0.037], [0.0285, -0.032], [0.0245, -0.028],
    [0.0235, 0.0], [0.0245, 0.028], [0.0285, 0.032], [0.0285, 0.037], [0.0255, 0.042], [0.0165, 0.042],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const socket = new THREE.LatheGeometry(sock, 40);
  bronze.push(socket);

  // лезвие: узкая шейка и расширяющаяся дугой режущая кромка
  const blade = relief(smoothShape([
    [0.0, 0.021], [0.045, 0.017], [0.085, 0.019], [0.125, 0.034], [0.158, 0.052],
    [0.172, 0.03], [0.178, 0.0], [0.172, -0.03], [0.158, -0.056], [0.125, -0.04],
    [0.085, -0.022], [0.045, -0.02], [0.0, -0.023],
  ], 160), { depth: 0.012, bevel: 0.0045, segments: 3, curveSegments: 6 });
  // сужение лезвия к кромке и смещение к втулке
  blade.computeBoundingBox();
  {
    const bb = blade.boundingBox;
    const p = blade.attributes.position;
    const zc = (bb.min.z + bb.max.z) / 2;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) - bb.min.x;           // 0 у втулки
      const k = 1 - 0.78 * THREE.MathUtils.smoothstep(x, 0.06, 0.185);
      p.setXYZ(i, x + 0.018, p.getY(i) - (bb.min.y + bb.max.y) / 2 + 0.0, (p.getZ(i) - zc) * k);
    }
    p.needsUpdate = true;
    blade.computeVertexNormals();
  }
  bronze.push(blade);
  // продольное ребро на лезвии
  for (const s of [1, -1]) {
    const rib = new THREE.CylinderGeometry(0.0032, 0.0018, 0.07, 10);
    rib.rotateZ(Math.PI / 2);
    rib.scale(1, 1, 0.6);
    rib.translate(0.06, 0, s * 0.0085);
    bronze.push(rib);
  }

  // обух-молоточек
  const butt = relief(smoothShape([
    [0.0, 0.015], [-0.02, 0.011], [-0.03, 0.013], [-0.042, 0.015], [-0.046, 0.0],
    [-0.042, -0.015], [-0.03, -0.013], [-0.02, -0.011], [0.0, -0.015],
  ], 80), { depth: 0.014, bevel: 0.004, segments: 2, curveSegments: 6 });
  butt.computeBoundingBox();
  butt.translate(-0.016 - butt.boundingBox.max.x, 0, -(butt.boundingBox.min.z + butt.boundingBox.max.z) / 2);
  bronze.push(butt);

  // фигурка горного козла на обухе (смотрит наружу)
  const goat = argaliGeo(0.05);
  goat.rotateY(Math.PI);
  goat.translate(-0.042, 0.015, 0);
  bronze.push(goat);

  const head = new THREE.Mesh(mergeGeometries(bronze), M.bronze);
  head.position.y = HEAD_Y;
  group.add(head);

  group.scale.setScalar(1.18);
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group, height: 0.66 * 1.18, viewHeight: 0.6 };
}
