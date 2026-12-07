import * as THREE from './three.js';

// Процедурные материалы: шум считается в шейдере по локальным координатам
// модели, поэтому не нужны тяжёлые файлы текстур.

const NOISE_GLSL = /* glsl */`
varying vec3 vObjPos;
float hash13(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x),
        mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x),
        mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 1.7; a *= 0.5; }
  return s / 0.9375;
}
`;

function patch(material, key, { color = '', rough = '', metal = '' }) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + NOISE_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + color)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + metal);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

export function createMaterials() {
  // Золото: тёплый металл с лёгкой неровностью полировки и потёртостями
  const gold = patch(new THREE.MeshPhysicalMaterial({
    color: 0xf1c25a, metalness: 1.0, roughness: 0.24, envMapIntensity: 1.35,
  }), 'gold', {
    color: `
      float gN = fbm3(vObjPos * 55.0);
      float gW = fbm3(vObjPos * 220.0);
      diffuseColor.rgb *= 0.86 + 0.22 * gN;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.62, 0.42), smoothstep(0.62, 0.8, gW) * 0.5);
    `,
    rough: `roughnessFactor = clamp(roughnessFactor + (gW - 0.5) * 0.22 + (gN - 0.5) * 0.08, 0.1, 0.6);`,
  });

  // Бронза с благородной патиной (зелёные окислы, тёмные раковины)
  const bronze = patch(new THREE.MeshStandardMaterial({
    color: 0xb98652, metalness: 0.95, roughness: 0.42, envMapIntensity: 1.1,
  }), 'bronze', {
    color: `
      float bN = fbm3(vObjPos * 32.0);
      float bF = fbm3(vObjPos * 120.0 + 3.1);
      float patina = smoothstep(0.56, 0.74, bN + (bF - 0.5) * 0.35) * 0.9;
      float pits = smoothstep(0.66, 0.78, bF) * (1.0 - patina);
      vec3 metalCol = diffuseColor.rgb * (0.7 + 0.35 * bF);
      vec3 verd = mix(vec3(0.05, 0.13, 0.10), vec3(0.14, 0.25, 0.19), bF);
      diffuseColor.rgb = mix(metalCol, verd, patina);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.06, 0.035), pits * 0.7);
    `,
    rough: `roughnessFactor = clamp(mix(roughnessFactor + (bF - 0.5) * 0.25, 0.88, patina), 0.18, 1.0);`,
    metal: `metalnessFactor = mix(metalnessFactor, 0.05, patina);`,
  });

  // Старое дерево рукояти (волокна идут вдоль оси Y)
  const wood = patch(new THREE.MeshStandardMaterial({
    color: 0x4a3322, metalness: 0.0, roughness: 0.8,
  }), 'wood', {
    color: `
      float wS = fbm3(vec3(vObjPos.x * 260.0, vObjPos.y * 6.0, vObjPos.z * 260.0));
      float wL = fbm3(vec3(vObjPos.x * 40.0, vObjPos.y * 2.0, vObjPos.z * 40.0));
      float grain = smoothstep(0.35, 0.75, wS);
      diffuseColor.rgb *= mix(0.62, 1.12, grain) * (0.85 + 0.3 * wL);
    `,
    rough: `roughnessFactor = clamp(roughnessFactor - grain * 0.12, 0.4, 1.0);`,
  });

  // Красный войлок головного убора
  const felt = patch(new THREE.MeshPhysicalMaterial({
    color: 0x6a0c0a, metalness: 0.0, roughness: 0.95,
    sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x9a2a20),
  }), 'felt', {
    color: `
      float fN = fbm3(vObjPos * 380.0);
      float fL = fbm3(vObjPos * 24.0);
      diffuseColor.rgb *= 0.78 + 0.28 * fN + 0.12 * (fL - 0.5);
    `,
  });

  // Кожа ремней
  const leather = patch(new THREE.MeshStandardMaterial({
    color: 0x3b2215, metalness: 0.0, roughness: 0.6, side: THREE.DoubleSide,
  }), 'leather', {
    color: `
      float lN = fbm3(vObjPos * 420.0);
      float lL = fbm3(vObjPos * 30.0);
      diffuseColor.rgb *= 0.72 + 0.3 * lN + 0.25 * (lL - 0.5);
    `,
    rough: `roughnessFactor = clamp(roughnessFactor + (lN - 0.5) * 0.3, 0.35, 0.95);`,
  });

  // Музейный манекен (матовый тёмный бархат)
  const mannequin = patch(new THREE.MeshStandardMaterial({
    color: 0x2b2a2c, metalness: 0.0, roughness: 0.96, envMapIntensity: 0.4,
  }), 'mannequin', {
    color: `diffuseColor.rgb *= 0.9 + 0.12 * fbm3(vObjPos * 300.0);`,
  });

  // Белый мрамор скульптуры (лёгкие серые прожилки, мягкий блеск)
  const marble = patch(new THREE.MeshPhysicalMaterial({
    color: 0xe9e4da, metalness: 0.0, roughness: 0.42, clearcoat: 0.15, clearcoatRoughness: 0.5,
    sheen: 0.4, sheenColor: new THREE.Color(0xfff4e6), sheenRoughness: 0.8, envMapIntensity: 0.7,
  }), 'marble', {
    color: `
      float mN = fbm3(vObjPos * 18.0);
      float mV = pow(1.0 - abs(sin(vObjPos.y * 40.0 + vObjPos.x * 25.0 + mN * 9.0)), 18.0);
      diffuseColor.rgb *= 0.95 + 0.06 * fbm3(vObjPos * 90.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.62, 0.62), mV * 0.35);
    `,
  });

  // Скульптурная бронза: тёмная, тёплая, с лёгкой неравномерной патиной
  const sculptBronze = patch(new THREE.MeshStandardMaterial({
    color: 0x6f4d33, metalness: 0.85, roughness: 0.4, envMapIntensity: 1.1,
  }), 'sculptBronze', {
    color: `
      float sN = fbm3(vObjPos * 40.0);
      float sF = fbm3(vObjPos * 160.0 + 2.0);
      diffuseColor.rgb *= 0.6 + 0.4 * sN;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.12, 0.08), smoothstep(0.62, 0.8, sF) * 0.5);
    `,
    rough: `roughnessFactor = clamp(roughnessFactor + (sF - 0.5) * 0.25, 0.2, 0.8);`,
  });

  const standMetal = new THREE.MeshStandardMaterial({
    color: 0x1a1a1c, metalness: 0.8, roughness: 0.35, envMapIntensity: 0.8,
  });

  const darkInner = new THREE.MeshStandardMaterial({ color: 0x1a0705, roughness: 1 });

  return { gold, bronze, wood, felt, leather, mannequin, standMetal, darkInner, marble, sculptBronze, patch };
}
