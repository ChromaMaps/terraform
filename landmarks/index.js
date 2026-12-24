import { buildPack } from '../landmark-packs.js?v=5.13.1';
import { buildNA } from './na.js?v=5.13.1';
import { buildEU } from './eu.js?v=5.13.1';
import { buildAPAC } from './apac.js?v=5.13.1';
import { buildAncient } from './ancient.js?v=5.13.1';
import { buildCastles } from './castles.js?v=5.13.1';

export function buildLandmark(key, add, extraSigns) {
  return buildNA(key, add, extraSigns)
    || buildEU(key, add, extraSigns)
    || buildAPAC(key, add, extraSigns)
    || buildAncient(key, add, extraSigns)
    || buildCastles(key, add, extraSigns)
    || buildPack(key, add, extraSigns);
}
