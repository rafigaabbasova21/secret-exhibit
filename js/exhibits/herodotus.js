import * as THREE from '../three.js';
import { mergeGeometries } from '../geo.js';
import { portraitGeometries } from './sculpt.js';

/**
 * Экспонат №2. Геродот — мраморный бюст в античной традиции
 * (по образцу римских копий с греческого оригинала, IV в. до н.э.):
 * зрелый мужчина с короткой кудрявой бородой и волосами,
 * гиматий, наброшенный на левое плечо, круглый профилированный сокль.
 */
export function buildHerodotus(M) {
  const group = new THREE.Group();
  const { socle, body } = portraitGeometries({ female: false, beard: true, hair: true, surface: 'drapery' });
  const statue = new THREE.Mesh(mergeGeometries([socle, ...body]), M.marble);
  statue.castShadow = true;
  statue.receiveShadow = true;
  group.add(statue);
  group.scale.setScalar(1.1);
  return { group, height: 0.6, viewHeight: 0.4 };
}
