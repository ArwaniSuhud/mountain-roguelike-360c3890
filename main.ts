// When the Mountain Calls — entrypoint (Node 22, standard library only).
//
// Hands the game in: copies game/ and screenshots/ to /output and writes
// /output/dossier.json with buildDossier from make.fun's game library,
// unchanged. Deterministic: two runs write the same bytes.
//
// Usage: node main.ts [/output]  — the grader runs it with no argument,
// so /output is the default. A path argument exists only for local runs.

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = resolve(fileURLToPath(new URL('.', import.meta.url)));
// The grader runs with no argument, so /output is the default. A path
// argument, or MAKEFUN_OUTPUT_DIR (the kit check's run command), exists
// only for local runs.
const outDir = resolve(process.argv[2] ?? process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

function copyTree(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src)) {
    const from = join(src, entry);
    const to = join(dest, entry);
    const stats = statSync(from);
    if (stats.isDirectory()) {
      copyTree(from, to);
    } else if (stats.isFile()) {
      cpSync(from, to);
      chmodSync(to, 0o644);
    }
  }
  chmodSync(dest, 0o755);
}

function main() {
  const gameSrc = join(repoRoot, 'game');
  const shotsSrc = join(repoRoot, 'screenshots');
  if (!existsSync(gameSrc)) throw new Error('game/ is missing from the repository');
  if (!existsSync(shotsSrc)) throw new Error('screenshots/ is missing from the repository');

  mkdirSync(outDir, { recursive: true });
  copyTree(gameSrc, join(outDir, 'game'));
  copyTree(shotsSrc, join(outDir, 'screenshots'));

  const dossier = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  const dossierPath = join(outDir, 'dossier.json');
  writeFileSync(dossierPath, dossier);
  chmodSync(dossierPath, 0o644);
}

main();
