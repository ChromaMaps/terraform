// Rewrites data/nrcan-buildings-index.json when NRCan publishes a new edition of its building file (every block moves then,
// and the tool leaves the outlines out until this is run). Needs network access to services.geo.ca:
//   npm install --no-save hyparquet@1.35.3 && node tools/nrcan-buildings-index.mjs
import { writeFileSync } from 'node:fs';
import { parquetMetadataAsync, asyncBufferFromUrl } from 'hyparquet';
import { FILE, packIndex } from '../canada-buildings.js';
const file = await asyncBufferFromUrl({ url: FILE });
const { bytes, groups } = packIndex(await parquetMetadataAsync(file), file.byteLength);
writeFileSync(new URL('../data/nrcan-buildings-index.json', import.meta.url), `{"bytes":${bytes},"groups":[\n${groups.map(g => JSON.stringify(g)).join(',\n')}\n]}\n`);
console.log(groups.length, 'blocks');
