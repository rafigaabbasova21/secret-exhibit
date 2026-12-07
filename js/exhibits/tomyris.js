import * as THREE from '../three.js';
import { loadGLBExhibit } from './glb.js';

/**
 * Экспонат №1. Томирис — царица массагетов (сакских племён), VI в. до н.э.
 * Расписной скульптурный бюст: высокий сакский колпак с золотыми бляхами
 * в зверином стиле, наушники, косы, гривна с головами барсов, меховая накидка.
 * Портрет — художественный образ (прижизненных изображений нет):
 * изображение создано ИИ (Canva), 3D-модель получена из него
 * нейросетью TRELLIS (Microsoft, открытая лицензия MIT).
 */
const MODEL_URL = new URL('../../assets/models/tomyris.glb', import.meta.url).href;

export function buildTomyris() {
  const { group, ready } = loadGLBExhibit(MODEL_URL, {
    height: 0.62,
    tweak: (mat) => {
      if (mat && 'roughness' in mat) {
        mat.roughness = Math.max(mat.roughness ?? 0.6, 0.55);
        mat.metalness = Math.min(mat.metalness ?? 0, 0.15);
        mat.envMapIntensity = 0.8;
      }
    },
  });
  return { group, height: 0.62, viewHeight: 0.4, ready };
}

export { THREE };
