import * as THREE from '../three.js';
import { strapGeometry, taperedTube, mergeGeometries, placed, basisQuat, smoothstep, smoothShape, relief } from '../geo.js';
import { curledPredatorGeo, argaliGeo } from './motifs.js';

/**
 * Экспонат №3. Реконструкция сакской парадной конской узды
 * (по материалам Иссыкского и Берельских курганов):
 * кожаные ремни (оголовье, налобный, носовой), бронзовые удила и
 * S-образные псалии, золотые бляхи-фалары с мотивом свернувшегося хищника,
 * налобная пластина с фигурой архара, ряды мелких золотых бляшек.
 * Узда показана на тёмном музейном манекене головы коня.
 */

const L = 0.27; // половина длины головы

function headDeform(x, y, z, out) {
  const t = (z + 1) / 2; // 0 — затылок, 1 — морда
  const w = 0.105 - 0.05 * smoothstep(0.12, 0.85, t) + 0.006 * smoothstep(0.85, 1.0, t);
  const h = 0.145 - 0.08 * smoothstep(0.08, 0.82, t);
  let Y;
  if (y < 0) Y = y * h * (1 + 0.38 * (1 - smoothstep(0.05, 0.5, t)));
  else Y = y * h * (0.8 + 0.06 * smoothstep(0.5, 0.95, t));
  // плоский лоб и выпуклые скулы
  const X = x * w * (1 + 0.12 * (1 - smoothstep(0.1, 0.5, t)) * Math.max(0, -y));
  return out.set(X, Y, z * L);
}

/** Точка на поверхности головы: theta — угол вокруг оси (0 — верх, +π/2 — правый бок), t — 0..1 вдоль. */
function headPoint(theta, t, out = new THREE.Vector3()) {
  const z = 2 * t - 1;
  const rho = Math.sqrt(Math.max(0, 1 - z * z));
  return headDeform(rho * Math.sin(theta), rho * Math.cos(theta), z, out);
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
function headFrame(theta, t) {
  const p = headPoint(theta, t);
  const e = 0.002;
  headPoint(theta + e, t, _a); headPoint(theta - e, t, _b);
  const dTheta = _a.clone().sub(_b).normalize();
  headPoint(theta, Math.min(t + e, 0.999), _c); headPoint(theta, Math.max(t - e, 0.001), _d);
  const dT = _c.clone().sub(_d).normalize();
  const n = new THREE.Vector3().crossVectors(dT, dTheta).normalize();
  // нормаль наружу
  const outward = new THREE.Vector3(p.x, p.y, 0);
  if (outward.lengthSq() > 1e-8 && n.dot(outward) < 0) n.negate();
  return { p, n, dTheta, dT };
}

function headGeometry(segU = 72, segV = 56) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= segV; i++) {
    const t = 0.0015 + (i / segV) * 0.997;
    for (let j = 0; j <= segU; j++) {
      const th = (j / segU) * Math.PI * 2;
      const { p, n } = headFrame(th, t);
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(j / segU, i / segV);
    }
  }
  for (let i = 0; i < segV; i++) {
    for (let j = 0; j < segU; j++) {
      const a = i * (segU + 1) + j, b = a + segU + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Ремень по пути в координатах (theta, t). */
function strapPath(path, width, closed = false, samples = 120, lift = 0.0015) {
  const curve = new THREE.CatmullRomCurve3(path.map(([th, t]) => new THREE.Vector3(th, t, 0)), closed, 'centripetal');
  const pts = [], nrm = [];
  const cnt = closed ? samples : samples + 1;
  for (let i = 0; i < cnt; i++) {
    const c = curve.getPoint(i / samples);
    const { p, n } = headFrame(c.x, c.y);
    pts.push(p.addScaledVector(n, lift));
    nrm.push(n);
  }
  return strapGeometry(pts, nrm, width, 0.0042, closed);
}

export function buildBridle(M) {
  const group = new THREE.Group();
  const head = new THREE.Group();
  const leather = [], gold = [], bronze = [], form = [];

  // --- манекен: голова, уши, шея
  form.push(headGeometry());
  for (const s of [1, -1]) {
    const { p, n } = headFrame(s * 0.42, 0.14);
    // ухо: вытянутая капля
    const earProf = [];
    for (let i = 0; i <= 12; i++) {
      const v = i / 12;
      earProf.push(new THREE.Vector2(0.026 * Math.sin(Math.PI * Math.pow(v, 0.75)) * (1 - 0.35 * v) + 0.0005, v * 0.075));
    }
    const ear = new THREE.LatheGeometry(earProf, 20);
    ear.scale(1, 1, 0.6);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0),
      n.clone().add(new THREE.Vector3(0, 0.6, -0.55)).normalize());
    form.push(placed(ear, p.clone().addScaledVector(n, -0.006), q));
  }

  // --- кожаные ремни
  // оголовье (через затылок за ушами) + щёчные ремни
  leather.push(strapPath([
    [1.88, 0.83], [1.74, 0.66], [1.64, 0.46], [1.56, 0.25], [1.25, 0.1], [0.65, 0.075], [0, 0.07],
    [-0.65, 0.075], [-1.25, 0.1], [-1.56, 0.25], [-1.64, 0.46], [-1.74, 0.66], [-1.88, 0.83],
  ], 0.024, false, 160));
  // налобный ремень
  leather.push(strapPath([[-1.58, 0.235], [-0.8, 0.215], [0, 0.205], [0.8, 0.215], [1.58, 0.235]], 0.02, false, 80));
  // носовой ремень (замкнутый)
  const nose = Array.from({ length: 12 }, (_, i) => [(i / 12) * Math.PI * 2, 0.735]);
  leather.push(strapPath(nose, 0.022, true, 120));
  // подбородный ремень
  leather.push(strapPath([[1.62, 0.32], [2.3, 0.24], [Math.PI, 0.22], [2 * Math.PI - 2.3, 0.24], [2 * Math.PI - 1.62, 0.32]], 0.016, false, 80));

  // --- удила и S-образные псалии (бронза)
  const ringPts = [];
  for (const s of [1, -1]) {
    const { p, n, dT, dTheta } = headFrame(s * 1.95, 0.85);
    const c = p.clone().addScaledVector(n, 0.012);
    ringPts.push(c);
    // кольцо удил
    const ring = new THREE.TorusGeometry(0.014, 0.0032, 10, 32);
    bronze.push(placed(ring, c, basisQuat(n, dT)));
    // псалий S-образный, с утолщениями-«копытцами» на концах
    const along = dT.clone();
    const sPts = [];
    for (let i = 0; i <= 16; i++) {
      const k = i / 16 * 2 - 1;
      // псалий лежит вдоль щеки, повторяя изгиб поверхности
      const f = headFrame(s * (1.95 - 0.62 * k), 0.85 + 0.035 * Math.sin(Math.PI * k));
      sPts.push(f.p.addScaledVector(f.n, 0.014 + 0.003 * (1 - k * k)));
    }
    const sCurve = new THREE.CatmullRomCurve3(sPts);
    bronze.push(taperedTube(sCurve, 40, 10, (u) => 0.0048 - 0.0012 * Math.sin(u * Math.PI)));
    for (const e of [0, 1]) {
      const knob = new THREE.SphereGeometry(0.0085, 14, 10);
      knob.scale(1, 1.4, 1);
      bronze.push(placed(knob, sCurve.getPoint(e), basisQuat(n, along)));
    }
  }
  // грызла удил (двусоставные) — проходят через рот
  const mid = ringPts[0].clone().add(ringPts[1]).multiplyScalar(0.5);
  for (const rp of ringPts) {
    const link = new THREE.CatmullRomCurve3([rp, rp.clone().lerp(mid, 0.5), mid]);
    bronze.push(taperedTube(link, 8, 8, () => 0.0042));
  }

  // --- золотые фалары на перекрестьях ремней
  const disc = (r) => {
    const prof = [];
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI / 2;
      prof.push(new THREE.Vector2(r * Math.sin(a), r * 0.16 * Math.cos(a)));
    }
    prof.push(new THREE.Vector2(r * 1.02, -0.001));
    const g = new THREE.LatheGeometry(prof.reverse(), 40);
    g.rotateX(Math.PI / 2);
    return g;
  };
  const phalera = (theta, t, r) => {
    const { p, n, dT } = headFrame(theta, t);
    const q = basisQuat(n, dT.clone().negate());
    const c = p.clone().addScaledVector(n, 0.0055);
    gold.push(placed(disc(r), c, q));
    const beadRing = new THREE.TorusGeometry(r * 0.98, 0.0022, 6, 40);
    gold.push(placed(beadRing, c, q));
    const pred = curledPredatorGeo(r * 1.45);
    gold.push(placed(pred, c.clone().addScaledVector(n, r * 0.12), q));
  };
  for (const s of [1, -1]) {
    phalera(s * 1.57, 0.24, 0.03);
    phalera(s * 1.66, 0.48, 0.026);
    phalera(s * 1.8, 0.735, 0.026);
  }

  // --- налобная пластина с архаром
  {
    const { p, n, dT } = headFrame(0, 0.39);
    const q = basisQuat(n, dT.clone().negate()); // x — вверх ко лбу
    const shield = relief(smoothShape([
      [0, 1.0], [0.3, 0.85], [0.42, 0.5], [0.38, 0.0], [0.25, -0.55], [0, -0.85],
      [-0.25, -0.55], [-0.38, 0.0], [-0.42, 0.5], [-0.3, 0.85],
    ], 120), { depth: 0.04, bevel: 0.035, scale: 0.075 });
    shield.rotateZ(Math.PI / 2);
    gold.push(placed(shield, p.clone().addScaledVector(n, 0.001), q));
    const arg = argaliGeo(0.075);
    arg.scale(1, 1, 0.35);      // рельеф: профиль фигуры лежит на пластине
    arg.rotateZ(Math.PI);       // голова к морде коня
    arg.translate(0.007, 0.04, 0.0075);
    gold.push(placed(arg, p.clone().addScaledVector(n, 0.002), q));
  }

  // --- мелкие золотые бляшки на ремнях
  const stud = new THREE.SphereGeometry(0.0075, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  stud.rotateX(Math.PI / 2);
  stud.scale(1, 1, 0.7);
  const studAt = (theta, t, lift = 0.0058) => {
    const { p, n, dT } = headFrame(theta, t);
    gold.push(placed(stud, p.clone().addScaledVector(n, lift), basisQuat(n, dT)));
  };
  for (let i = 0; i < 14; i++) {
    const th = -1.45 + (i / 13) * 2.9;
    if (Math.abs(th) < 0.12) continue;
    studAt(th, 0.735);
  }
  for (const s of [1, -1]) {
    for (const t of [0.33, 0.39, 0.57, 0.63]) studAt(s * (1.6 + (t - 0.3) * 0.2), t);
    for (let i = 1; i < 6; i++) studAt(s * (0.12 + i * 0.25), 0.21 + i * 0.002);
  }

  // --- сборка головы
  const addMesh = (parts, mat) => {
    const m = new THREE.Mesh(mergeGeometries(parts), mat);
    m.castShadow = true; m.receiveShadow = true;
    head.add(m);
    return m;
  };
  addMesh(form, M.mannequin);
  addMesh(leather, M.leather);
  addMesh(bronze, M.bronze);
  addMesh(gold, M.gold);

  head.rotation.x = 0.82;              // морда опущена вперёд
  head.position.set(0, 0.43, 0.05);
  group.add(head);

  // --- шея манекена
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.0, -0.16), new THREE.Vector3(0, 0.22, -0.14), new THREE.Vector3(0, 0.44, -0.07),
  ]);
  const neck = new THREE.Mesh(taperedTube(neckCurve, 24, 40, (u) => 0.105 - 0.03 * u, true), M.mannequin);
  neck.scale.x = 0.85;
  neck.castShadow = true; neck.receiveShadow = true;
  group.add(neck);
  // основание
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 48), M.standMetal);
  plinth.position.set(0, 0.01, -0.13);
  plinth.receiveShadow = true;
  group.add(plinth);

  group.position.z = 0.06;
  return { group, height: 0.65, viewHeight: 0.38 };
}
