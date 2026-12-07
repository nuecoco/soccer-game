// Derby at Dusk — entry program (Node 22, standard library only).
//
// Copies game/ and screenshots/ from beside this file into the output
// directory and writes /output/dossier.json with the vendored make.fun
// library. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program is deterministic: it copies files in a fixed order, writes
// no timestamps, and the dossier is a pure function of the files it reads,
// so two runs write the same bytes.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots
// or one over 256 KiB; more than 993 files in game/ or 48 MiB of game files
// in all, or a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), {
  recursive: true,
});

let dossier: Uint8Array;
try {
  dossier = buildDossier(out, caps);
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`dossier error (${error.limit}): ${error.message}`);
    process.exit(1);
  }
  throw error;
}

if (dossier.length > DOSSIER_MAX_BYTES) {
  console.error(`dossier too large: ${dossier.length} bytes`);
  process.exit(1);
}
if (dossier.length === 0) {
  console.error('dossier is empty');
  process.exit(1);
}

writeFileSync(join(out, 'dossier.json'), dossier);
console.log(
  `wrote ${join(out, 'dossier.json')} (${dossier.length} bytes)`,
);
console.log(
  `game/ and screenshots/ copied to ${out} (${DOSSIER_MAX_IMAGES} screenshots max)`,
);
