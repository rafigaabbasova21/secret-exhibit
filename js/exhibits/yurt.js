import * as THREE from '../three.js';
import { mergeGeometries, placed, taperedTube } from '../geo.js';

/**
 * Экспонат №3. Казахская юрта (киіз үй) — музейный макет.
 * Решётчатые стены (кереге), купол из жердей (уық), венец-шанырак
 * с перекрещёнными дугами (күлдіреуіш), белый войлок с орнаментом
 * «қошқар мүйіз» (бараний рог), резная дверь, циновка шым-ши,
 * верёвки-бау. С одной стороны войлок подвёрнут, чтобы была видна решётка.
 */

const R = 0.25;     // радиус стены
const WALL = 0.14;  // высота стены
const RISE = 0.16;  // подъём купола
const SR = 0.07;    // радиус шанырака

/* ---------- орнамент на холсте ---------- */
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function feltFill(g, w, h, base = [233, 226, 210]) {
  g.fillStyle = `rgb(${base.join(',')})`;
  g.fillRect(0, 0, w, h);
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 16;
    d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.9;
  }
  g.putImageData(img, 0, 0);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(120, 100, 70, ${Math.random() * 0.05})`;
    g.beginPath();
    g.ellipse(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 8 + Math.random() * 20, Math.random() * 3, 0, Math.PI * 2);
    g.fill();
  }
}
/** «Қошқар мүйіз»: стебель и два завитка, как рога барана. */
function ramHorn(g, cx, cy, s, color, lw) {
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(cx, cy + s * 0.55);
  g.lineTo(cx, cy);
  g.stroke();
  const Rr = s * 0.3;
  for (const dir of [1, -1]) {
    g.beginPath();
    const T = Math.PI * 1.7;
    for (let i = 0; i <= 40; i++) {
      const t = (i / 40) * T;
      const r = Rr * (1 - 0.62 * (t / T));
      const a = dir > 0 ? t : Math.PI - t;
      const ccx = cx - dir * Rr;
      const x = ccx + r * Math.cos(a);
      const y = cy - r * Math.sin(a);
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  }
}
function band(g, x0, y0, w, h, bg, fg, step) {
  g.fillStyle = bg;
  g.fillRect(x0, y0, w, h);
  g.fillStyle = fg;
  g.fillRect(x0, y0 + 2, w, 2);
  g.fillRect(x0, y0 + h - 4, w, 2);
  for (let x = x0 + step / 2; x < x0 + w; x += step) ramHorn(g, x, y0 + h * 0.5, h * 0.72, fg, Math.max(2, h * 0.09));
}

function tex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function wallTexture() {
  const [c, g] = canvas(2048, 200);
  feltFill(g, 2048, 200);
  band(g, 0, 6, 2048, 46, '#8e1d17', '#efdcae', 64);
  g.fillStyle = '#6a1510';
  g.fillRect(0, 178, 2048, 22);
  g.fillStyle = '#efdcae';
  for (let x = 0; x < 2048; x += 22) { g.beginPath(); g.moveTo(x, 200); g.lineTo(x + 11, 182); g.lineTo(x + 22, 200); g.fill(); }
  return tex(c);
}
function roofTexture() {
  const [c, g] = canvas(1024, 256);
  feltFill(g, 1024, 256, [228, 220, 203]);
  band(g, 0, 214, 1024, 40, '#8e1d17', '#efdcae', 52);
  return tex(c);
}
function shiTexture() {
  const [c, g] = canvas(512, 200);
  g.fillStyle = '#cdb98e';
  g.fillRect(0, 0, 512, 200);
  for (let x = 0; x < 512; x += 4) {
    g.fillStyle = x % 8 ? '#bfa877' : '#d8c69c';
    g.fillRect(x, 0, 2, 200);
  }
  // ромбы шым-ши, обмотанные цветной шерстью
  for (let x = 0; x < 512; x += 64) {
    for (const [col, s] of [['#7d1b14', 34], ['#1d1d1d', 22], ['#d79a2b', 10]]) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(x + 32, 100 - s * 1.6); g.lineTo(x + 32 + s, 100); g.lineTo(x + 32, 100 + s * 1.6); g.lineTo(x + 32 - s, 100);
      g.fill();
    }
  }
  return tex(c);
}
function doorTexture() {
  const [c, g] = canvas(256, 320);
  g.fillStyle = '#8a2c18';
  g.fillRect(0, 0, 256, 320);
  g.strokeStyle = '#d9a441';
  g.lineWidth = 6;
  g.strokeRect(14, 14, 228, 292);
  g.lineWidth = 3;
  g.strokeRect(30, 30, 196, 260);
  ramHorn(g, 128, 110, 110, '#d9a441', 7);
  ramHorn(g, 128, 230, 90, '#d9a441', 6);
  return tex(c);
}

/* ---------- геометрия ---------- */
function setAngularUV(geo, repeat) {
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    let a = Math.atan2(p.getX(i), p.getZ(i));
    if (a < 0) a += Math.PI * 2;
    uv.setX(i, (a / (Math.PI * 2)) * repeat);
  }
  uv.needsUpdate = true;
}

const DOOR_HALF = 0.24;            // ±угол дверного проёма
const OPEN0 = 1.2, OPEN1 = 1.95;   // участок с подвёрнутым войлоком (справа)

export function buildYurt(M) {
  const group = new THREE.Group();
  const felt = new THREE.MeshStandardMaterial({ map: wallTexture(), roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.4 });
  const roofMat = new THREE.MeshStandardMaterial({ map: roofTexture(), roughness: 0.95, side: THREE.DoubleSide, envMapIntensity: 0.4 });
  const shiMat = new THREE.MeshStandardMaterial({ map: shiTexture(), roughness: 0.85, side: THREE.DoubleSide });
  const doorMat = new THREE.MeshStandardMaterial({ map: doorTexture(), roughness: 0.55 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb59a6a, roughness: 0.9 });
  const BASE = 0.012;

  // основание макета
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.03, R + 0.034, BASE, 64), M.standMetal);
  base.position.y = BASE / 2;
  group.add(base);

  // войлочная стена: два участка (дверь спереди, открытая решётка справа)
  const wallParts = [];
  const seg = (a0, a1) => {
    const g = new THREE.CylinderGeometry(R, R, WALL, Math.ceil((a1 - a0) * 20), 1, true, a0, a1 - a0);
    g.translate(0, BASE + WALL / 2, 0);
    setAngularUV(g, 1);
    wallParts.push(g);
  };
  seg(DOOR_HALF, OPEN0);
  seg(OPEN1, Math.PI * 2 - DOOR_HALF);
  // у открытого участка войлок закрывает только верх
  const upper = new THREE.CylinderGeometry(R, R, 0.03, 20, 1, true, OPEN0, OPEN1 - OPEN0);
  upper.translate(0, BASE + WALL - 0.015, 0);
  setAngularUV(upper, 1);
  wallParts.push(upper);
  const wall = new THREE.Mesh(mergeGeometries(wallParts), felt);
  group.add(wall);

  // подвёрнутый рулон войлока
  const rollPts = [];
  for (let i = 0; i <= 16; i++) {
    const a = OPEN0 + (OPEN1 - OPEN0) * (i / 16);
    rollPts.push(new THREE.Vector3(Math.sin(a) * (R + 0.012), BASE + WALL - 0.038, Math.cos(a) * (R + 0.012)));
  }
  const roll = new THREE.Mesh(taperedTube(new THREE.CatmullRomCurve3(rollPts), 32, 16, () => 0.012), felt);
  group.add(roll);

  // шым-ши (циновка) за решёткой
  const shi = new THREE.CylinderGeometry(R - 0.006, R - 0.006, WALL - 0.03, 20, 1, true, OPEN0 - 0.02, OPEN1 - OPEN0 + 0.04);
  shi.translate(0, BASE + (WALL - 0.03) / 2, 0);
  setAngularUV(shi, 3);
  group.add(new THREE.Mesh(shi, shiMat));

  // кереге — решётка из перекрещённых планок
  const woodParts = [];
  const s0 = OPEN0 * R, s1 = OPEN1 * R;
  const step = 0.022;
  for (const dir of [1, -1]) {
    for (let s = s0 - WALL; s < s1 + WALL; s += step) {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const y = (WALL - 0.03) * (i / 8);
        const ss = s + dir * y;
        if (ss < s0 || ss > s1) continue;
        const a = ss / R;
        pts.push(new THREE.Vector3(Math.sin(a) * (R + 0.002), BASE + y, Math.cos(a) * (R + 0.002)));
      }
      if (pts.length < 2) continue;
      woodParts.push(taperedTube(new THREE.CatmullRomCurve3(pts), 8, 4, () => 0.0022));
    }
  }

  // купол: войлок по профилю из жердей
  const roofProf = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const r = R + 0.004 - (R - SR) * t;
    const y = BASE + WALL + RISE * (Math.sin(t * Math.PI / 2) * 0.35 + t * 0.65);
    roofProf.push(new THREE.Vector2(r, y));
  }
  const roof = new THREE.Mesh(new THREE.LatheGeometry(roofProf, 96), roofMat);
  group.add(roof);

  // шанырак с дугами-күлдіреуіш
  const topY = BASE + WALL + RISE;
  const ring = new THREE.TorusGeometry(SR, 0.008, 10, 48);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, topY + 0.004, 0);
  woodParts.push(ring);
  for (const axis of [0, Math.PI / 2]) {
    for (const off of [-0.032, 0, 0.032]) {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12 * 2 - 1;
        const half = Math.sqrt(SR * SR - off * off);
        const along = t * half;
        const lift = 0.032 * (1 - t * t);
        const x = Math.cos(axis) * along - Math.sin(axis) * off;
        const z = Math.sin(axis) * along + Math.cos(axis) * off;
        pts.push(new THREE.Vector3(x, topY + 0.006 + lift, z));
      }
      woodParts.push(taperedTube(new THREE.CatmullRomCurve3(pts), 24, 6, () => 0.004));
    }
  }
  // концы уықов, видимые у шанырака
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const g = new THREE.CylinderGeometry(0.003, 0.003, 0.02, 6);
    g.rotateX(Math.PI / 2);
    g.rotateY(a);
    woodParts.push(placed(g, new THREE.Vector3(Math.sin(a) * (SR + 0.008), topY - 0.002, Math.cos(a) * (SR + 0.008))));
  }

  // дверь: рама + две створки
  const doorH = WALL - 0.006;
  const doorW = 2 * R * Math.sin(DOOR_HALF);
  const dz = R * Math.cos(DOOR_HALF);
  for (const s of [1, -1]) {
    const post = new THREE.BoxGeometry(0.012, doorH + 0.01, 0.016);
    post.translate(s * (doorW / 2 - 0.004), BASE + doorH / 2, dz + 0.004);
    woodParts.push(post);
  }
  const lintel = new THREE.BoxGeometry(doorW + 0.004, 0.012, 0.018);
  lintel.translate(0, BASE + doorH, dz + 0.004);
  woodParts.push(lintel);
  const sill = new THREE.BoxGeometry(doorW + 0.004, 0.008, 0.02);
  sill.translate(0, BASE + 0.004, dz + 0.004);
  woodParts.push(sill);
  const leafW = (doorW - 0.02) / 2;
  for (const s of [1, -1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, doorH - 0.02, 0.006), [M.wood, M.wood, M.wood, M.wood, doorMat, M.wood]);
    leaf.position.set(s * (leafW / 2 + 0.0005), BASE + doorH / 2, dz + 0.002);
    leaf.castShadow = true;
    group.add(leaf);
  }

  // верёвки-бау: поясом по стене и по куполу
  const ropes = [];
  for (const y of [BASE + WALL - 0.004, BASE + WALL * 0.45]) {
    const pts = [];
    for (let i = 0; i <= 64; i++) {
      const a = DOOR_HALF + 0.03 + (Math.PI * 2 - 2 * DOOR_HALF - 0.06) * (i / 64);
      const rr = R + (y > BASE + WALL * 0.5 ? 0.005 : (a > OPEN0 - 0.05 && a < OPEN1 + 0.05 ? 0.018 : 0.004));
      pts.push(new THREE.Vector3(Math.sin(a) * rr, y, Math.cos(a) * rr));
    }
    ropes.push(taperedTube(new THREE.CatmullRomCurve3(pts), 160, 6, () => 0.0024));
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const pts = roofProf.map((v) => new THREE.Vector3(Math.sin(a) * (v.x + 0.003), v.y + 0.002, Math.cos(a) * (v.x + 0.003)));
    ropes.push(taperedTube(new THREE.CatmullRomCurve3(pts), 40, 6, () => 0.0022));
  }
  group.add(new THREE.Mesh(mergeGeometries(ropes), ropeMat));
  group.add(new THREE.Mesh(mergeGeometries(woodParts), M.wood));

  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  group.scale.setScalar(1.05);
  return { group, height: 0.4, viewHeight: 0.22 };
}
