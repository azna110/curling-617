// Aurora Sheet hand-in (Node 22, standard library only).
// Copies game/ and screenshots/ from beside this file into /output (or
// MAKEFUN_OUTPUT_DIR outside the grader) and writes /output/dossier.json
// with the vendored make.fun library, unchanged from the kit.
// The /output mount itself is never removed — only its children are
// cleared, and a cleanup failure can never fail the run.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function clearOutputChildren(dir: string): void {
  // Best effort only: stale children go, the mount stays, errors are swallowed.
  try {
    mkdirSync(dir, { recursive: true });
    for (const name of readdirSync(dir)) {
      try {
        rmSync(join(dir, name), { recursive: true, force: true });
      } catch {
        // A child that refuses to clear must not fail the hand-in.
      }
    }
  } catch {
    // Even listing the output must not fail the run; the copies below
    // overwrite what they need.
  }
}

if (!existsSync(join(here, 'game', 'index.html'))) {
  console.error('main.ts: game/index.html is missing beside this file.');
  process.exit(1);
}

clearOutputChildren(out);
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}
writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
console.log('Aurora Sheet handed in: game/, screenshots/ and dossier.json written.');
