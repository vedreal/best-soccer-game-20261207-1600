// Harbor Derby entrypoint: hand the game in.
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with buildDossier from vendor/makefun-game.ts. Node 22
// standard library only; no network, no timestamps, so two runs write
// byte-identical output.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// Where the grader expects the entry: /output, or MAKEFUN_OUTPUT_DIR outside it.
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
// The repository root is the directory holding this file.
const repoRoot = dirname(fileURLToPath(import.meta.url));

const gameDir = join(repoRoot, 'game');
const shotsDir = join(repoRoot, 'screenshots');

for (const [label, dir] of [['game', gameDir], ['screenshots', shotsDir]] as const) {
  if (!existsSync(dir)) throw new Error(`harbor-derby main.ts: ${label}/ is missing next to main.ts`);
}

// Start from a clean output directory so stale files can never leak in.
// The grader mounts the output directory itself, so never remove, rename,
// or recreate it: only clear the entries inside it, and create it only
// when it does not exist yet.
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
for (const entry of readdirSync(outDir)) {
  rmSync(join(outDir, entry), { recursive: true, force: true });
}

// Copy both trees verbatim, sorted by path so the walk order is stable.
cpSync(gameDir, join(outDir, 'game'), { recursive: true });
cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

// The dossier is built from the copied trees, with the bounty's own caps.
const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`harbor-derby: wrote ${outDir} (dossier.json ${dossier.length} bytes)`);
