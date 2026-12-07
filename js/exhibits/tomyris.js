import * as THREE from '../three.js';
import { mergeGeometries, placed, taperedTube, bendToCylinder, relief, polyShape, ellipsoid } from '../geo.js';
import { portraitGeometries, HEAD_Y, BUST_TOP } from './sculpt.js';
import { featherGeo, mountainGeo, argaliGeo, birdGeo } from './motifs.js';

/**
 * Экспонат №1. Томирис — царица массагетов (сакских племён), VI в. до н.э.
 * Скульптурный бюст в бронзе: высокий остроконечный сакский колпак
 * с золотыми бляшками, наушники-назатыльник, косы, золотая гривна на шее,
 * чешуйчатый доспех. Портрет — художественный образ: прижизненных изображений нет.
 */
export function buildTomyris(M) {
  const group = new THREE.Group();
  const { socle, body } = portraitGeometries({ female: true, beard: false, hair: false, surface: 'armor' });
  const bronzeParts = [socle, ...body];
  const goldParts = [];

  // --- остроконечный колпак (по Геродоту: «высокие прямые остроконечные шапки»)
  const H = 0.27, R0 = 0.09, Y0 = 0.03;
  const radius = (h) => R0 * Math.pow(Math.max(0, 1 - h / H), 0.85);
  const prof = [];
  for (let i = 0; i <= 40; i++) {
    const h = (i / 40) * H;
    prof.push(new THREE.Vector2(Math.max(radius(h), 0.0012), h));
  }
  prof.push(new THREE.Vector2(0, H + 0.001));
  const cap = new THREE.LatheGeometry(prof, 64);

  const capGold = [];
  const rim = new THREE.TorusGeometry(R0 + 0.002, 0.0045, 10, 80);
  rim.rotateX(Math.PI / 2);
  rim.translate(0, 0.004, 0);
  capGold.push(rim);

  const Y = new THREE.Vector3(0, 1, 0);
  const onCap = (geo, theta, h, bend = true) => {
    const r = radius(h);
    const dr = (radius(h + 0.001) - radius(h - 0.001)) / 0.002;
    const u = new THREE.Vector3(Math.sin(theta), 0, Math.cos(theta));
    const n = u.clone().addScaledVector(Y, -dr).normalize();
    const t = u.clone().multiplyScalar(dr).add(Y).normalize();
    const x = new THREE.Vector3().crossVectors(t, n).normalize();
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, t, n));
    const p = u.multiplyScalar(r).add(new THREE.Vector3(0, h, 0)).addScaledVector(n, 0.001);
    capGold.push(placed(bend ? bendToCylinder(geo, r) : geo, p, q));
  };
  for (let i = 0; i < 16; i++) onCap(mountainGeo(0.034), (i / 16) * Math.PI * 2, 0.024);
  [-0.42, 0, 0.42].forEach((th) => {
    const f = featherGeo(0.11);
    f.scale(0.6, 1, 1);
    onCap(f, th, 0.105);
  });
  for (const th of [Math.PI / 2, -Math.PI / 2, Math.PI]) onCap(birdGeo(0.034, th < 0), th, 0.09);
  const rh = relief(polyShape([[0, -0.6], [0.45, 0], [0, 0.6], [-0.45, 0]]), { depth: 0.12, bevel: 0.12, segments: 2, scale: 0.011 });
  for (let h = 0.17; h < 0.24; h += 0.022) {
    const n = Math.max(4, Math.floor((Math.PI * 2 * radius(h)) / 0.022));
    for (let i = 0; i < n; i++) onCap(rh.clone(), ((i + 0.5) / n) * Math.PI * 2, h, false);
  }
  const tip = argaliGeo(0.05);
  tip.translate(0, H - 0.003, 0);
  capGold.push(tip);

  // ставим колпак на голову: слегка овальный и наклонён назад
  const capM = new THREE.Matrix4().compose(
    new THREE.Vector3(0, HEAD_Y + Y0, 0.004),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0, 0)),
    new THREE.Vector3(0.9, 1, 1.07),
  );
  cap.applyMatrix4(capM);
  bronzeParts.push(cap);
  const capGoldGeo = mergeGeometries(capGold);
  capGoldGeo.applyMatrix4(capM);
  goldParts.push(capGoldGeo);

  // --- наушники и назатыльник (сакский башлык)
  const flap = new THREE.CylinderGeometry(R0 * 0.98, R0 * 1.04, 0.12, 56, 6, true, 0.95, Math.PI * 2 - 1.9);
  {
    const p = flap.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      // ниже — уже к шее спереди
      const k = 1 - 0.12 * Math.max(0, -y / 0.06);
      p.setXYZ(i, p.getX(i) * k, y, p.getZ(i));
    }
    flap.computeVertexNormals();
  }
  flap.scale(0.9, 1, 1.07);
  flap.translate(0, HEAD_Y + Y0 - 0.058, 0.004);
  bronzeParts.push(flap);
  // --- две косы, спускающиеся на грудь
  for (const s of [1, -1]) {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.07, HEAD_Y - 0.035, 0.03),
      new THREE.Vector3(s * 0.074, HEAD_Y - 0.09, 0.05),
      new THREE.Vector3(s * 0.08, BUST_TOP + 0.005, 0.075),
      new THREE.Vector3(s * 0.085, BUST_TOP - 0.035, 0.1),
      new THREE.Vector3(s * 0.083, BUST_TOP - 0.075, 0.108),
    ]);
    bronzeParts.push(taperedTube(c, 60, 14, (u) => 0.014 * (1 - 0.3 * u) * (0.88 + 0.12 * Math.abs(Math.sin(u * 60)))));
    const tie = new THREE.TorusGeometry(0.0085, 0.003, 8, 20);
    const end = c.getPoint(0.93);
    goldParts.push(placed(tie, end, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), c.getTangent(0.93))));
  }

  // --- золотая гривна (шейный обруч) с концами-навершиями
  const torc = new THREE.TorusGeometry(0.063, 0.0065, 12, 64, Math.PI * 2 - 0.55);
  torc.rotateX(Math.PI / 2);
  torc.rotateY(-Math.PI / 2 - 0.275);
  torc.translate(0, BUST_TOP + 0.012, -0.004);
  goldParts.push(torc);
  for (const s of [1, -1]) {
    const a = Math.PI / 2 + s * 0.275;
    const knob = ellipsoid(0.011, 0.009, 0.012, 16, 10);
    goldParts.push(placed(knob, new THREE.Vector3(Math.cos(a) * 0.063, BUST_TOP + 0.012, Math.sin(a) * 0.063 - 0.004)));
  }

  const bronze = new THREE.Mesh(mergeGeometries(bronzeParts), M.sculptBronze);
  const gold = new THREE.Mesh(mergeGeometries(goldParts), M.gold);
  for (const m of [bronze, gold]) { m.castShadow = true; m.receiveShadow = true; group.add(m); }
  group.scale.setScalar(1.08);
  return { group, height: 0.75, viewHeight: 0.42 };
}
