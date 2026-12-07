import * as THREE from '../three.js';
import { smoothShape, polyShape, relief, taperedTube, mergeGeometries, placed, ellipsoid } from '../geo.js';

// Мотивы сакского «звериного стиля»: стилизованные животные и птицы,
// известные по находкам (Иссыкский курган, Берель, Шиликты, Тасмола).

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);

/** Конь с подогнутыми ногами (профиль, смотрит вправо). Ширина ≈ 1. */
const HORSE = [
  [-0.80, 0.40], [-0.70, 0.50], [-0.52, 0.55], [-0.20, 0.52], [0.12, 0.55], [0.30, 0.62],
  [0.42, 0.82], [0.50, 1.00], [0.53, 1.16], [0.59, 1.06], [0.65, 1.10], [0.69, 0.99],
  [0.84, 0.82], [0.96, 0.68], [0.93, 0.59], [0.80, 0.61], [0.68, 0.68], [0.57, 0.58],
  [0.55, 0.42], [0.70, 0.30], [0.80, 0.16], [0.72, 0.07], [0.50, 0.15], [0.30, 0.13],
  [0.05, 0.14], [-0.22, 0.13], [-0.08, 0.05], [-0.22, -0.01], [-0.48, 0.07], [-0.62, 0.20],
  [-0.72, 0.22], [-0.86, 0.12], [-0.90, 0.24],
];

/** Птица на ветке (профиль вправо). */
const BIRD = [
  [-0.95, 0.30], [-0.62, 0.48], [-0.22, 0.58], [0.12, 0.68], [0.28, 0.90], [0.46, 1.02],
  [0.62, 0.98], [0.90, 0.90], [0.64, 0.84], [0.52, 0.76], [0.48, 0.58], [0.36, 0.36],
  [0.14, 0.22], [-0.28, 0.20], [-0.64, 0.24],
];

/** Стреловидная («перо») пластина. */
const FEATHER = [
  [0, 1.0], [0.11, 0.78], [0.14, 0.5], [0.11, 0.22], [0.05, 0.0], [-0.05, 0.0],
  [-0.11, 0.22], [-0.14, 0.5], [-0.11, 0.78],
];

/** Горы — пластины нижнего пояса. */
const MOUNTAIN = [
  [-0.5, 0], [0.5, 0], [0.5, 0.42], [0.32, 0.78], [0.16, 0.52], [0, 0.95],
  [-0.16, 0.55], [-0.32, 0.8], [-0.5, 0.42],
];

export function horseGeo(size, mirror = false) {
  return relief(smoothShape(HORSE, 200, mirror), { depth: 0.06, bevel: 0.06, scale: size });
}
export function birdGeo(size, mirror = false) {
  return relief(smoothShape(BIRD, 140, mirror), { depth: 0.06, bevel: 0.06, scale: size });
}
export function featherGeo(size) {
  const g = relief(smoothShape(FEATHER, 120), { depth: 0.03, bevel: 0.03, scale: size });
  // центральная жилка
  const rib = new THREE.CylinderGeometry(0.012 * size, 0.018 * size, 0.92 * size, 8);
  rib.translate(0, 0, 0.085 * size);
  return mergeGeometries([g, rib]);
}
export function mountainGeo(size) {
  return relief(polyShape(MOUNTAIN), { depth: 0.05, bevel: 0.05, segments: 2, scale: size });
}

/** Свернувшийся в кольцо хищник (барс) — классический сакский мотив. Диаметр ≈ 1. */
export function curledPredatorGeo(size) {
  const parts = [];
  const R = 0.36;
  const a0 = Math.PI * 0.62, a1 = a0 - Math.PI * 1.72;
  const arc = new THREE.CatmullRomCurve3(
    Array.from({ length: 24 }, (_, i) => {
      const a = a0 + (a1 - a0) * (i / 23);
      return V(Math.cos(a) * R, Math.sin(a) * R, 0);
    }),
  );
  parts.push(taperedTube(arc, 64, 14, (u) => 0.13 + 0.03 * Math.sin(u * Math.PI) - 0.06 * Math.max(0, u - 0.82) / 0.18));
  // голова
  const hp = V(Math.cos(a0) * R, Math.sin(a0) * R, 0);
  const dir = V(-Math.sin(a0), Math.cos(a0), 0); // касательная назад по дуге
  const head = hp.clone().addScaledVector(dir, -0.12).addScaledVector(hp.clone().normalize(), -0.02);
  parts.push(placed(ellipsoid(0.15, 0.13, 0.11), head));
  parts.push(placed(ellipsoid(0.075, 0.06, 0.06), head.clone().add(V(0.06, -0.12, 0.01))));          // морда
  parts.push(placed(ellipsoid(0.05, 0.05, 0.035), head.clone().add(V(-0.12, 0.08, 0.02))));          // ухо
  parts.push(placed(ellipsoid(0.03, 0.03, 0.03), head.clone().add(V(0.02, -0.02, 0.1))));            // глаз
  // хвост закручен внутрь кольца
  const tail = new THREE.CatmullRomCurve3([
    V(Math.cos(a1) * R, Math.sin(a1) * R, 0),
    V(Math.cos(a1 - 0.5) * 0.2, Math.sin(a1 - 0.5) * 0.2, 0.02),
    V(0.02, -0.06, 0.03), V(0.1, 0.04, 0.03), V(0.03, 0.1, 0.03),
  ]);
  parts.push(taperedTube(tail, 40, 10, (u) => 0.055 - 0.025 * u));
  // лапы внутри кольца
  for (const a of [a0 - 0.75, a0 - 1.2, a1 + 1.0, a1 + 0.55]) {
    parts.push(placed(ellipsoid(0.06, 0.05, 0.05), V(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.02)));
  }
  const g = mergeGeometries(parts);
  g.scale(size, size, size * 0.5);
  g.computeBoundingBox();
  g.translate(0, 0, -g.boundingBox.min.z);
  return g;
}

/**
 * Архар (горный баран) — объёмная фигурка, стоит на y = 0, смотрит вдоль +X.
 * Длина тела ≈ 1 * size.
 */
export function argaliGeo(size) {
  const parts = [];
  parts.push(placed(ellipsoid(0.42, 0.2, 0.17), V(0, 0.56, 0)));
  parts.push(placed(ellipsoid(0.2, 0.21, 0.16), V(0.27, 0.6, 0)));
  parts.push(taperedTube(new THREE.CatmullRomCurve3([V(0.3, 0.62), V(0.4, 0.74), V(0.47, 0.84)]), 12, 12, (u) => 0.1 - 0.03 * u));
  const head = ellipsoid(0.14, 0.075, 0.07);
  head.rotateZ(-0.55);
  parts.push(placed(head, V(0.55, 0.84, 0)));
  // ноги
  for (const [x, z, k] of [[0.26, 0.08, 0.05], [0.24, -0.08, -0.03], [-0.28, 0.08, -0.05], [-0.3, -0.08, 0.04]]) {
    const leg = new THREE.CatmullRomCurve3([V(x, 0.5, z), V(x + k, 0.25, z), V(x, 0.0, z)]);
    parts.push(taperedTube(leg, 10, 8, (u) => 0.05 - 0.025 * u));
  }
  parts.push(placed(ellipsoid(0.05, 0.07, 0.04), V(-0.43, 0.6, 0))); // хвост
  // закрученные рога
  for (const side of [1, -1]) {
    const c = V(0.45, 0.86, 0);
    const pts = [];
    const n = 28;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const a = 0.55 + t * Math.PI * 1.55;
      const r = 0.075 + 0.07 * t;
      pts.push(V(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, side * (0.035 + 0.11 * t)));
    }
    parts.push(taperedTube(new THREE.CatmullRomCurve3(pts), 48, 10, (u) => 0.045 - 0.036 * u));
  }
  // уши
  for (const side of [1, -1]) parts.push(placed(ellipsoid(0.04, 0.018, 0.025), V(0.46, 0.84, side * 0.07)));
  const g = mergeGeometries(parts);
  g.scale(size, size, size);
  return g;
}
