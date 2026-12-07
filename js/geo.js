import * as THREE from './three.js';

/** Плавный замкнутый контур по точкам (Catmull-Rom). */
export function smoothShape(points, divisions = 160, mirror = false) {
  const pts = points.map(([x, y]) => new THREE.Vector3(mirror ? -x : x, y, 0));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const sp = curve.getSpacedPoints(divisions);
  sp.pop();
  return new THREE.Shape(sp.map((v) => new THREE.Vector2(v.x, v.y)));
}

/** Ломаный контур (острые углы). */
export function polyShape(points, mirror = false) {
  const s = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(mirror ? -x : x, y) : s.moveTo(mirror ? -x : x, y)));
  s.closePath();
  return s;
}

/**
 * Рельефная пластина: выдавливание контура с фаской.
 * Центр по X/Y, тыльная сторона на z = 0, затем масштаб.
 */
export function relief(shape, { depth = 0.08, bevel = 0.05, segments = 3, scale = 1, curveSegments = 12 } = {}) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.85,
    bevelSegments: segments, curveSegments,
  });
  g.computeBoundingBox();
  const bb = g.boundingBox;
  g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -bb.min.z);
  g.scale(scale, scale, scale);
  return g;
}

/** Изгиб плоской пластины по цилиндру радиуса R (чтобы прилегала к поверхности). */
export function bendToCylinder(geo, R) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const a = x / R;
    p.setXYZ(i, (R + z) * Math.sin(a), p.getY(i), (R + z) * Math.cos(a) - R);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/** Трубка переменного радиуса вдоль кривой (рога, хвосты, псалии). */
export function taperedTube(curve, segments, radial, radiusFn, caps = true) {
  const frames = curve.computeFrenetFrames(segments, false);
  const pos = [], nor = [], uv = [], idx = [];
  const P = new THREE.Vector3();
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    curve.getPointAt(u, P);
    const N = frames.normals[i], B = frames.binormals[i];
    const r = radiusFn(u);
    for (let j = 0; j <= radial; j++) {
      const v = (j / radial) * Math.PI * 2;
      const s = Math.sin(v), c = -Math.cos(v);
      const nx = c * N.x + s * B.x, ny = c * N.y + s * B.y, nz = c * N.z + s * B.z;
      pos.push(P.x + r * nx, P.y + r * ny, P.z + r * nz);
      nor.push(nx, ny, nz);
      uv.push(u, j / radial);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = (i + 1) * (radial + 1) + j;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  if (caps) {
    for (const end of [0, 1]) {
      curve.getPointAt(end, P);
      const T = curve.getTangentAt(end).multiplyScalar(end ? 1 : -1);
      const center = pos.length / 3;
      pos.push(P.x, P.y, P.z); nor.push(T.x, T.y, T.z); uv.push(end, 0.5);
      const ring = end ? segments * (radial + 1) : 0;
      for (let j = 0; j < radial; j++) {
        if (end) idx.push(center, ring + j, ring + j + 1);
        else idx.push(center, ring + j + 1, ring + j);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * Плоский ремень вдоль набора точек с заданными нормалями поверхности.
 */
export function strapGeometry(points, normals, width, thickness, closed = false) {
  const n = points.length;
  const pos = [], idx = [];
  const T = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const prev = closed ? points[(i - 1 + n) % n] : points[Math.max(i - 1, 0)];
    const next = closed ? points[(i + 1) % n] : points[Math.min(i + 1, n - 1)];
    T.subVectors(next, prev).normalize();
    N.copy(normals[i]);
    B.crossVectors(T, N).normalize();
    N.crossVectors(B, T).normalize();
    const p = points[i];
    const hw = width / 2;
    c.copy(p).addScaledVector(B, -hw); pos.push(c.x, c.y, c.z);
    c.copy(p).addScaledVector(B, hw); pos.push(c.x, c.y, c.z);
    c.copy(p).addScaledVector(B, hw).addScaledVector(N, thickness); pos.push(c.x, c.y, c.z);
    c.copy(p).addScaledVector(B, -hw).addScaledVector(N, thickness); pos.push(c.x, c.y, c.z);
  }
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n;
    for (let k = 0; k < 4; k++) {
      const a = i * 4 + k, b = i * 4 + ((k + 1) % 4);
      const a2 = j * 4 + k, b2 = j * 4 + ((k + 1) % 4);
      idx.push(a, a2, b, b, a2, b2);
    }
  }
  if (!closed) {
    idx.push(0, 1, 2, 0, 2, 3);
    const l = (n - 1) * 4;
    idx.push(l, l + 2, l + 1, l, l + 3, l + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const uv = new Float32Array((pos.length / 3) * 2);
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Объединение геометрий в одну (меньше вызовов отрисовки). */
export function mergeGeometries(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let total = 0;
  for (const g of parts) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
  let o = 0;
  for (const g of parts) {
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

/** Геометрия с применённой матрицей (для объединения). */
export function placed(geo, position, quaternion, scale = 1) {
  const m = new THREE.Matrix4().compose(
    position, quaternion || new THREE.Quaternion(),
    typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : scale,
  );
  return geo.clone().applyMatrix4(m);
}

/** Кватернион из базиса: z — нормаль поверхности, x — заданное направление. */
export function basisQuat(normal, xHint) {
  const z = normal.clone().normalize();
  const x = xHint.clone().addScaledVector(z, -xHint.dot(z)).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

export function ellipsoid(rx, ry, rz, w = 24, h = 16) {
  const g = new THREE.SphereGeometry(1, w, h);
  g.scale(rx, ry, rz);
  return g;
}

export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
