// VOIDLIGHT SURVEY — entrypoint.
//
// This file stages the entry and writes its make.fun dossier. The order of
// work is deliberate:
//
//   1. Locate the entry (the files beside this script) and the destination
//      (MAKEFUN_OUTPUT_DIR, falling back to /output).
//   2. Audit game/ and screenshots/ against the bounty's caps. Every
//      over-cap item is reported, by path, on stderr — nothing is staged
//      while any refusal stands.
//   3. Mirror game/ and screenshots/ into the destination.
//   4. Ask the kit's buildDossier to describe the staged copy and write
//      the result as dossier.json next to it.
//
// The dossier is always built from the staged copy, so the file the scorer
// reads describes exactly what was handed in. Only Node's standard library
// is used here; the single kit import is buildDossier, its error type and
// the cap constants the kit documents.

import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
} from './vendor/makefun-game.ts';

// The caps this bounty hands the dossier builder. They come from the
// competition's gate: the text budget, the screenshot count and size, and
// the game tree's entry count, byte total and path length.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
} as const;

// One thing the audit found wrong: where it is, and which cap it breaks.
interface Refusal {
  where: string;
  problem: string;
}

// ---------------------------------------------------------------- the audit

// The first bytes of a PNG and of a JPEG, the two kinds of screenshot the
// dossier accepts.
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];

// Whether `bytes` opens with `signature`.
function startsWithSignature(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((b, i) => bytes[i] === b);
}

// How long `s` is in UTF-8 bytes (a path's length is measured in bytes,
// not characters).
function utf8Length(s: string): number {
  return Buffer.byteLength(s, 'utf8');
}

// Walk game/ once, gathering every refusal the tree itself carries: a
// missing or non-directory game/, a link or special file, too many entries,
// too many bytes, or a path longer than the cap allows. `rel` is the path
// below game/ currently being walked; `tally` accumulates the running
// counts so the caps can be judged as the walk goes.
function auditGameTree(
  gameDir: string,
  rel: string,
  tally: { entries: number; bytes: number },
  found: Refusal[],
): void {
  let listing;
  try {
    listing = readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true });
  } catch (err) {
    found.push({
      where: `game/${rel}`,
      problem: `cannot be listed (${(err as Error).message})`,
    });
    return;
  }
  for (const entry of listing) {
    const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
    const shown = `game/${path}`;
    if (utf8Length(path) > GAME_PATH_MAX_BYTES) {
      found.push({
        where: shown,
        problem: `path is ${utf8Length(path)} bytes, over the ${GAME_PATH_MAX_BYTES}-byte path cap (game_path_max_bytes)`,
      });
    }
    let info;
    try {
      info = lstatSync(join(gameDir, path));
    } catch {
      found.push({ where: shown, problem: 'cannot be read' });
      continue;
    }
    tally.entries += 1;
    if (tally.entries > DOSSIER_CAPS.game_max_files) {
      found.push({
        where: 'game/',
        problem: `holds more than the ${DOSSIER_CAPS.game_max_files} files and directories allowed (game_max_files)`,
      });
    }
    if (info.isDirectory()) {
      auditGameTree(gameDir, path, tally, found);
    } else if (info.isFile()) {
      tally.bytes += info.size;
      if (tally.bytes > DOSSIER_CAPS.game_max_bytes) {
        found.push({
          where: 'game/',
          problem: `its files come to more than the ${DOSSIER_CAPS.game_max_bytes} bytes allowed (game_max_bytes)`,
        });
      }
    } else {
      found.push({
        where: shown,
        problem: 'a symbolic link or special file (game/ holds plain files and directories only)',
      });
    }
  }
}

// The game/ audit as a whole, including the page the game must hold.
function auditGame(gameDir: string): Refusal[] {
  const found: Refusal[] = [];
  if (!existsSync(gameDir)) {
    found.push({
      where: 'game/',
      problem: 'no such directory: a game is a directory of static files, its index.html at its root',
    });
    return found;
  }
  if (!lstatSync(gameDir).isDirectory()) {
    found.push({ where: 'game/', problem: 'not a directory (a game is a directory of static files)' });
    return found;
  }
  auditGameTree(gameDir, '', { entries: 0, bytes: 0 }, found);
  const page = join(gameDir, 'index.html');
  if (!existsSync(page)) {
    found.push({
      where: 'game/index.html',
      problem: 'no such file: a game is a directory of static files, its index.html at its root',
    });
  } else if (lstatSync(page).isDirectory()) {
    found.push({ where: 'game/index.html', problem: 'a directory, not the page' });
  } else if (lstatSync(page).size > INDEX_HTML_MAX_BYTES) {
    found.push({
      where: 'game/index.html',
      problem: `${lstatSync(page).size} bytes, over the ${INDEX_HTML_MAX_BYTES} a page may be`,
    });
  }
  return found;
}

// The screenshots/ audit: the directory must exist and hold at least one
// image and no more than the cap, each image within the byte cap and a PNG
// or a JPEG by its opening bytes. Dotfiles are skipped, as the dossier
// builder skips them.
function auditShots(shotsDir: string): Refusal[] {
  const found: Refusal[] = [];
  if (!existsSync(shotsDir)) {
    found.push({ where: 'screenshots/', problem: 'no such directory' });
    return found;
  }
  if (!lstatSync(shotsDir).isDirectory()) {
    found.push({ where: 'screenshots/', problem: 'not a directory' });
    return found;
  }
  const names = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
  if (names.length === 0) {
    found.push({ where: 'screenshots/', problem: 'holds no image' });
  }
  if (names.length > DOSSIER_CAPS.screenshots.max) {
    found.push({
      where: 'screenshots/',
      problem: `holds ${names.length} images, over the ${DOSSIER_CAPS.screenshots.max} allowed (screenshots.max)`,
    });
  }
  for (const name of names) {
    const shown = `screenshots/${name}`;
    const full = join(shotsDir, name);
    if (!lstatSync(full).isFile()) {
      found.push({ where: shown, problem: 'not a plain file' });
      continue;
    }
    const bytes = readFileSync(full);
    if (bytes.length > DOSSIER_CAPS.screenshots.max_bytes) {
      found.push({
        where: shown,
        problem: `${bytes.length} bytes, over the ${DOSSIER_CAPS.screenshots.max_bytes} an image may be (screenshots.max_bytes)`,
      });
    }
    if (!startsWithSignature(bytes, PNG_SIGNATURE) && !startsWithSignature(bytes, JPEG_SIGNATURE)) {
      found.push({ where: shown, problem: 'neither PNG nor JPEG (a screenshot opens with the PNG or JPEG magic bytes)' });
    }
  }
  return found;
}

// ---------------------------------------------------------------- the staging

// Stage one directory tree into the output: copy every file and
// subdirectory, creating each destination directory as it is reached.
function stageTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) {
      stageTree(src, dst);
    } else if (entry.isFile()) {
      copyFileSync(src, dst);
    }
  }
}

// ---------------------------------------------------------------- the entrypoint

function run(): number {
  const entryDir = dirname(fileURLToPath(import.meta.url));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const gameSrc = join(entryDir, 'game');
  const shotsSrc = join(entryDir, 'screenshots');

  // Refuse loudly, listing everything that is over a cap, before staging
  // anything: the output directory must never hold a partial entry, so a
  // failed audit leaves it untouched.
  const refusals = [...auditGame(gameSrc), ...auditShots(shotsSrc)];
  if (refusals.length > 0) {
    for (const r of refusals) console.error(`refused: ${r.where}: ${r.problem}`);
    return 1;
  }

  mkdirSync(outDir, { recursive: true });
  stageTree(gameSrc, join(outDir, 'game'));
  stageTree(shotsSrc, join(outDir, 'screenshots'));

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(outDir, DOSSIER_CAPS);
  } catch (err) {
    // The builder is the final word on what the dossier can hold; a
    // refusal here (a text cap the Game block cannot fit, say) is reported
    // the same way and stops the run.
    if (err instanceof DossierError) {
      console.error(`refused: dossier: ${err.message}`);
      return 1;
    }
    throw err;
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  return 0;
}

process.exitCode = run();
