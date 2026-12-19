import { buildNA } from './na.js?v=4.9.0';
import { buildEU } from './eu.js?v=4.9.0';
import { buildAPAC } from './apac.js?v=4.9.0';

export function buildLandmark(key, add, extraSigns) {
  return buildNA(key, add, extraSigns)
    || buildEU(key, add, extraSigns)
    || buildAPAC(key, add, extraSigns);
}
