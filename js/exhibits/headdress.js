import * as THREE from '../three.js';
import { bendToCylinder, mergeGeometries, placed, relief, polyShape } from '../geo.js';
import { horseGeo, birdGeo, featherGeo, mountainGeo, curledPredatorGeo, argaliGeo } from './motifs.js';

/**
 * Экспонат №1. Реконструкция высокого остроконечного головного убора
 * «Золотого человека» (Иссыкский курган, V–IV вв. до н.э.):
 * красный войлочный колпак, золотые пластины — кони, барсы, птицы на деревьях,
 * горы по нижнему краю, стреловидные пластины спереди и фигурка архара на вершине.
 */
export function buildHeaddress(M) {
  const group = new THREE.Group();
  const H = 0.64;     // высота колпака
  const R0 = 0.105;   // радиус основания

  const radius = (h) => {
    const s = THREE.MathUtils.clamp(h / H, 0, 1);
    return R0 * Math.pow(1 - s, 0.8) * (1 + 0.04 * Math.sin(Math.min(s / 0.3, 1) * Math.PI));
  };

  // --- войлочный колпак
  const prof = [];
  for (let i = 0; i <= 80; i++) {
    const h = (i / 80) * H;
    prof.push(new THREE.Vector2(Math.max(radius(h), 0.0015), h));
  }
  prof.push(new THREE.Vector2(0, H + 0.002));
  const cone = new THREE.Mesh(new THREE.LatheGeometry(prof, 72), M.felt);
  group.add(cone);

  const bottom = new THREE.Mesh(new THREE.CircleGeometry(R0, 48), M.darkInner);
  bottom.rotation.x = Math.PI / 2;
  bottom.position.y = 0.001;
  group.add(bottom);

  // --- золотой нижний обод с витым шнуром
  const bandProf = [
    new THREE.Vector2(R0 - 0.001, 0.0), new THREE.Vector2(R0 + 0.005, 0.001),
    new THREE.Vector2(radius(0.03) + 0.005, 0.029), new THREE.Vector2(radius(0.03) - 0.001, 0.031),
  ];
  const goldParts = [];
  goldParts.push(new THREE.LatheGeometry(bandProf, 72));
  for (let k = 0; k < 2; k++) {
    const y = k ? 0.031 : 0.003;
    const tor = new THREE.TorusGeometry(radius(y) + 0.005, 0.0028, 8, 96);
    tor.rotateX(Math.PI / 2);
    tor.translate(0, y, 0);
    goldParts.push(tor);
  }

  // Ориентация детали на поверхности конуса
  const Y = new THREE.Vector3(0, 1, 0);
  const frame = (theta, h, off = 0.0012) => {
    const r = radius(h);
    const dr = (radius(h + 0.001) - radius(h - 0.001)) / 0.002;
    const u = new THREE.Vector3(Math.sin(theta), 0, Math.cos(theta));
    const n = u.clone().addScaledVector(Y, -dr).normalize();
    const t = u.clone().multiplyScalar(dr).add(Y).normalize();
    const x = new THREE.Vector3().crossVectors(t, n).normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, t, n));
    const p = u.multiplyScalar(r).add(new THREE.Vector3(0, h, 0)).addScaledVector(n, off);
    return { p, q, r };
  };
  const addPlate = (geo, theta, h, tilt = 0) => {
    const { p, q, r } = frame(theta, h);
    const g = bendToCylinder(geo, r);
    if (tilt) g.rotateZ(tilt);
    goldParts.push(placed(g, p, q));
  };

  // Горы по нижнему поясу
  const nM = 14;
  for (let i = 0; i < nM; i++) addPlate(mountainGeo(0.044), (i / nM) * Math.PI * 2, 0.056);

  // Пара коней спереди (смотрят друг на друга)
  addPlate(horseGeo(0.058, true), 0.62, 0.118);
  addPlate(horseGeo(0.058, false), -0.62, 0.118);

  // Четыре стреловидные пластины спереди
  [-0.6, -0.2, 0.2, 0.6].forEach((th, i) => {
    const f = featherGeo(0.15);
    f.scale(0.62, 1, 1);
    addPlate(f, th, 0.245, (i - 1.5) * -0.06);
  });

  // Барсы, свернувшиеся в кольцо, по бокам и сзади
  for (const th of [1.55, -1.55]) addPlate(curledPredatorGeo(0.062), th, 0.12);
  addPlate(horseGeo(0.058, false), Math.PI + 0.62, 0.118);
  addPlate(horseGeo(0.058, true), Math.PI - 0.62, 0.118);

  // Птицы на деревьях (символ Мирового древа) — пояс выше середины
  const nB = 6;
  for (let i = 0; i < nB; i++) {
    const th = (i / nB) * Math.PI * 2 + Math.PI / nB;
    const hT = 0.385;
    const stem = relief(polyShape([[-0.5, 0], [0.5, 0], [0.4, 1], [-0.4, 1]]), { depth: 0.2, bevel: 0.15, scale: 0.0075 });
    stem.scale(1, 7.5, 1);
    addPlate(stem, th, hT - 0.045);
    const branch = relief(polyShape([[-1, -0.12], [1, -0.12], [1, 0.12], [-1, 0.12]]), { depth: 0.2, bevel: 0.2, scale: 0.012 });
    addPlate(branch, th, hT - 0.02);
    addPlate(birdGeo(0.038, i % 2 === 1), th, hT + 0.004);
  }

  // Мелкие нашивные бляшки рядами (треугольники и ромбы)
  const tri = relief(polyShape([[-0.5, 0], [0.5, 0], [0, 0.85]]), { depth: 0.12, bevel: 0.12, segments: 2, scale: 0.013 });
  const rhomb = relief(polyShape([[0, -0.6], [0.45, 0], [0, 0.6], [-0.45, 0]]), { depth: 0.12, bevel: 0.12, segments: 2, scale: 0.013 });
  let row = 0;
  for (let h = 0.17; h < 0.585; h += 0.026, row++) {
    if (Math.abs(h - 0.385) < 0.06) continue;
    const r = radius(h);
    const n = Math.max(5, Math.floor((Math.PI * 2 * r) / 0.026));
    for (let i = 0; i < n; i++) {
      const th = ((i + (row % 2) * 0.5) / n) * Math.PI * 2;
      const wrapped = Math.atan2(Math.sin(th), Math.cos(th));
      if (h < 0.34 && Math.abs(wrapped) < 0.72) continue;          // зона стрел
      if (h < 0.17 && Math.abs(Math.abs(wrapped) - 1.9) < 0.7) continue;
      const { p, q } = frame(th, h);
      goldParts.push(placed(row % 2 ? rhomb : tri, p, q));
    }
  }

  // Золотое навершие и архар на вершине
  const capProf = [];
  for (let i = 0; i <= 12; i++) {
    const h = H - 0.05 + (i / 12) * 0.05;
    capProf.push(new THREE.Vector2(Math.max(radius(h) + 0.0018, 0.002), h));
  }
  capProf.push(new THREE.Vector2(0, H + 0.004));
  goldParts.push(new THREE.LatheGeometry(capProf, 48));
  const ring = new THREE.TorusGeometry(radius(H - 0.05) + 0.002, 0.002, 6, 48);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, H - 0.05, 0);
  goldParts.push(ring);
  const ped = new THREE.CylinderGeometry(0.008, 0.006, 0.012, 16);
  ped.translate(0, H + 0.006, 0);
  goldParts.push(ped);
  const arg = argaliGeo(0.07);
  arg.translate(0, H + 0.012, 0);
  goldParts.push(arg);

  const gold = new THREE.Mesh(mergeGeometries(goldParts), M.gold);
  group.add(gold);

  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group, height: H + 0.08, viewHeight: 0.34 };
}
