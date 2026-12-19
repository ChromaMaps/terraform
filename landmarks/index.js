import { buildNA } from './na.js?v=5.1.0';
import { buildEU } from './eu.js?v=5.1.0';
import { buildAPAC } from './apac.js?v=5.1.0';

export function buildLandmark(key, add, extraSigns) {
  return buildNA(key, add, extraSigns)
    || buildEU(key, add, extraSigns)
    || buildAPAC(key, add, extraSigns);
}
