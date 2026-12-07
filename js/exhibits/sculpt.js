import * as THREE from '../three.js';
import { smoothstep as ss, taperedTube, ellipsoid, mergeGeometries, placed } from '../geo.js';

// Процедурная «лепка» скульптурного портрета: голова, шея, бюст, постамент-сокль.
// Единицы — метры, лицо смотрит вдоль +Z.

function hash3(x, y, z) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440670441)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let xf = x - xi, yf = y - yi, zf = z - zi;
  xf = xf * xf * (3 - 2 * xf); yf = yf * yf * (3 - 2 * yf); zf = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf),
    l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf), zf);
}
// «Кудри»: гребни шума
function curls(x, y, z, f) {
  const a = 1 - Math.abs(2 * noise3(x * f, y * f, z * f) - 1);
  const b = 1 - Math.abs(2 * noise3(x * f * 2.1 + 7, y * f * 2.1, z * f * 2.1) - 1);
  return a * a * 0.7 + b * b * 0.3;
}

/**
 * Голова. female — мягкие черты; beard — борода и усы; hair — кудрявые волосы.
 */
export function sculptHead({ female = false, beard = false, hair = true, segments = [220, 170] } = {}) {
  const g = new THREE.SphereGeometry(1, segments[0], segments[1]);
  const P = g.attributes.position;
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  const k = female
    ? { brow: 0.0022, nose: 0.78, lipU: 0.0068, lipL: 0.0078, chin: 0.009, cheek: 0.008, jaw: 0.25, eye: 1.0 }
    : { brow: 0.0055, nose: 1.0, lipU: 0.0055, lipL: 0.0062, chin: 0.012, cheek: 0.006, jaw: 0.22, eye: 1.0 };

  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    let px = x * 0.074, py = y * 0.102, pz = z * (z > 0 ? 0.094 : 0.1);
    const low = ss(0.0, 0.1, -py);
    px *= 1 - k.jaw * low;
    if (pz < 0) pz *= 1 - 0.32 * low;
    else pz += 0.02 * low * z * z;          // плоскость лица, подбородок вперёд
    if (py > 0 && pz > 0) pz *= 1 - 0.06 * ss(0.03, 0.1, py); // покатый лоб
    p.set(px, py, pz);
    n.copy(p).normalize();

    const G = (cx, cy, cz, sx, sy, sz, A) => {
      const dx = (p.x - cx) / sx, dy = (p.y - cy) / sy, dz = (p.z - cz) / sz;
      return A * Math.exp(-(dx * dx + dy * dy + dz * dz));
    };
    const S = (cx, cy, cz, sx, sy, sz, A) => G(cx, cy, cz, sx, sy, sz, A) + G(-cx, cy, cz, sx, sy, sz, A);

    let d = 0;
    d += S(0.028, 0.025, 0.085, 0.022, 0.007, 0.03, k.brow);               // надбровья
    d += G(0, 0.018, 0.09, 0.01, 0.01, 0.03, k.brow * 0.6);
    d += S(0.03, 0.006, 0.085, 0.016, 0.011, 0.03, -0.014);                 // глазницы
    d += S(0.03, 0.005, 0.085, 0.0095, 0.0068, 0.03, 0.0095);               // глазные яблоки
    d += S(0.03, 0.0115, 0.085, 0.012, 0.003, 0.03, 0.0025);                // верхние веки
    d += S(0.03, -0.002, 0.085, 0.011, 0.0025, 0.03, 0.0015);               // нижние веки
    d += G(0, 0.004, 0.09, 0.0065, 0.012, 0.03, 0.009 * k.nose);            // переносица
    d += G(0, -0.016, 0.09, 0.0075, 0.012, 0.03, 0.02 * k.nose);           // спинка носа
    d += G(0, -0.031, 0.09, 0.0085, 0.0075, 0.03, 0.029 * k.nose);           // кончик
    d += S(0.0105, -0.034, 0.085, 0.0058, 0.0058, 0.03, 0.012 * k.nose);   // крылья носа
    d += G(0, -0.042, 0.09, 0.008, 0.003, 0.03, -0.003);
    d += S(0.046, -0.006, 0.075, 0.016, 0.012, 0.03, k.cheek);              // скулы
    d += S(0.021, -0.046, 0.08, 0.004, 0.012, 0.03, -0.0022);               // носогубные складки
    d += G(0, -0.052, 0.085, 0.017, 0.0045, 0.03, k.lipU);                  // верхняя губа
    d += G(0, -0.064, 0.08, 0.014, 0.0055, 0.03, k.lipL);                   // нижняя губа
    d += G(0, -0.058, 0.085, 0.019, 0.0016, 0.03, -0.004);                  // линия рта
    d += G(0, -0.073, 0.08, 0.012, 0.004, 0.03, -0.003);
    d += G(0, -0.088, 0.07, 0.018, 0.014, 0.035, k.chin);                   // подбородок
    d += S(0.066, 0.02, 0.04, 0.012, 0.02, 0.03, -0.003);                   // виски
    d += S(0.058, -0.06, 0.0, 0.014, 0.016, 0.03, 0.004);                   // углы челюсти

    let extra = 0;
    if (hair) {
      const hairY = -0.05 + 0.05 * ss(-0.06, 0.0, p.z) + 0.054 * ss(0.02, 0.07, p.z);
      const mask = ss(hairY - 0.004, hairY + 0.012, p.y);
      extra = mask * (0.007 + 0.006 * curls(p.x, p.y, p.z, 105));
    }
    if (beard) {
      const lip = Math.exp(-((p.x / 0.021) ** 2 + ((p.y + 0.06) / 0.013) ** 2)) * ss(0.04, 0.07, p.z);
      const mask = ss(-0.026, -0.05, p.y) * ss(-0.035, 0.0, p.z) * (1 - lip);
      const bd = mask * (0.004 + 0.02 * ss(-0.06, -0.115, p.y) + 0.005 * curls(p.x, p.y, p.z, 95));
      extra = Math.max(extra, bd);
      d += S(0.012, -0.0475, 0.088, 0.012, 0.0038, 0.03, 0.0042);             // усы
    }
    p.addScaledVector(n, d + extra);
    P.setXYZ(i, p.x, p.y, p.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Уши (пара). */
export function earsGeo() {
  const parts = [];
  for (const s of [1, -1]) {
    const e = ellipsoid(0.010, 0.029, 0.018, 20, 14);
    const lobe = ellipsoid(0.007, 0.008, 0.008, 12, 8);
    lobe.translate(0.001, -0.024, 0.004);
    const rim = new THREE.TorusGeometry(0.014, 0.0035, 8, 24, Math.PI * 1.3);
    rim.rotateY(Math.PI / 2);
    rim.rotateX(-0.6);
    rim.scale(1, 1.6, 1);
    rim.translate(0.004, 0.002, -0.002);
    const ear = mergeGeometries([e, lobe, rim]);
    ear.rotateZ(s * -0.12);
    ear.rotateY(s * 0.3);
    ear.translate(s * 0.07, -0.004, -0.004);
    parts.push(ear);
  }
  return mergeGeometries(parts);
}

/** Шея от плеч к голове. */
export function neckGeo(y0, y1, z = -0.008) {
  const c = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, y0, z - 0.004), new THREE.Vector3(0, (y0 + y1) / 2, z), new THREE.Vector3(0, y1, z + 0.004),
  ]);
  const g = taperedTube(c, 16, 40, (u) => 0.06 - 0.007 * u, false);
  g.scale(1, 1, 0.92);
  return g;
}

/**
 * Бюст (плечи и грудь), основание на y = 0.
 * surface: 'drapery' — складки гиматия; 'armor' — чешуйчатый доспех.
 */
export function bustGeo(surface = 'drapery') {
  const g = new THREE.SphereGeometry(1, 120, 48, 0, Math.PI * 2, 0, Math.PI / 2);
  const P = g.attributes.position;
  const A = 0.19, B = 0.118, C = 0.105;
  const nrm = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = Math.max(0, P.getY(i)), z = P.getZ(i);
    let X = x * A, Y = Math.pow(y, 0.55) * B, Z = z * C;
    // плечи покатые, грудь вперёд
    Y -= 0.025 * ss(0.3, 1.0, Math.abs(x)) * y;
    if (z > 0) Z += 0.012 * (1 - Math.abs(x)) * (1 - y);
    nrm.set(X / (A * A), Y / (B * B), Z / (C * C)).normalize();
    let d = 0;
    const rNeck = Math.hypot(X / 0.07, Z / 0.06);
    if (surface === 'drapery') {
      // гиматий через левое плечо: диагональные складки
      const band = ss(-0.06, 0.02, X * 0.9 + (Y - 0.08) * 1.4) * ss(1.1, 1.6, rNeck);
      d += band * (0.003 + 0.0022 * Math.sin((X * 0.75 - Y) * 210 + noise3(X * 40, Y * 40, Z * 40) * 3));
      d += (1 - band) * 0.0015 * Math.sin((X + Y * 0.3) * 90) * ss(1.2, 2.0, rNeck);
    } else if (surface === 'armor') {
      const s = 0.0115;
      const row = Math.floor((Y + 0.2) / s);
      const u = (Math.atan2(X / A, Z / C) * 0.16) / s + (row % 2) * 0.5;
      const fu = u - Math.floor(u) - 0.5;
      const fv = (Y + 0.2) / s - row;
      const scale = 0.0024 * (1 - 4 * fu * fu) * (0.35 + 0.65 * fv);
      const collar = 1 - ss(1.15, 1.45, rNeck);
      d += ss(1.45, 1.6, rNeck) * scale + collar * 0.004;
    }
    P.setXYZ(i, X + nrm.x * d, Y + nrm.y * d, Z + nrm.z * d);
  }
  g.computeVertexNormals();
  const cap = new THREE.CircleGeometry(1, 120);
  cap.rotateX(Math.PI / 2);
  cap.scale(A, 1, C + 0.004);
  return mergeGeometries([g, cap]);
}

/** Классический круглый сокль. Высота 0.13 м. */
export function socleGeo() {
  const prof = [
    [0.001, 0], [0.1, 0], [0.1, 0.026], [0.093, 0.032], [0.08, 0.047], [0.06, 0.072],
    [0.047, 0.096], [0.051, 0.106], [0.066, 0.12], [0.07, 0.13], [0.001, 0.13],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(prof, 64);
}

export const SOCLE_H = 0.13;
export const BUST_TOP = SOCLE_H + 0.112;
export const HEAD_Y = 0.39;

/** Сборка: сокль + бюст + шея + голова + уши. Возвращает геометрии для слияния. */
export function portraitGeometries({ female, beard, hair, surface }) {
  const head = sculptHead({ female, beard, hair });
  head.translate(0, HEAD_Y, 0.012);
  const ears = earsGeo();
  ears.translate(0, HEAD_Y, 0.012);
  const neck = neckGeo(BUST_TOP - 0.03, HEAD_Y - 0.045);
  const bust = bustGeo(surface);
  bust.translate(0, SOCLE_H, 0);
  return { socle: socleGeo(), body: [head, ears, neck, bust] };
}

export { placed };
