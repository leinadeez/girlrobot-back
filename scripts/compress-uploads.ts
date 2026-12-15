// One-time migration: convert existing uploaded images to resized WebP and point
// the database at the new files.
//
//   pnpm compress-uploads              dry run: report what would change, write nothing
//   pnpm compress-uploads --apply      convert, rewrite database paths, verify
//   pnpm compress-uploads --rollback   put the originals and the old paths back
//   pnpm compress-uploads --purge --yes   delete the saved originals for good
//
// How --apply stays safe for visitors and for you:
//   1. New .webp files are written NEXT TO the originals (nothing is removed yet).
//   2. Database paths are rewritten with targeted $set updates, so concurrent
//      writes (reactions, visits) are never overwritten.
//   3. Only after every referenced file is verified on disk are the originals
//      moved to uploads/.originals/ (a dotfolder, which express does not serve).
//      The old->new mapping is kept in uploads/.originals/migration-map.json.
// Files that are animated, or that would not get smaller, are left untouched.

import mongoose from 'mongoose';
import { copyFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import { basename, dirname, extname, join, relative, sep } from 'path';
import sharp from 'sharp';
import config from '../config.js';
import { MAX_DIMENSION, isAnimated, toWebp } from '../services/images.js';

const UPLOADS = config.uploadsDir;
const ORIGINALS = join(UPLOADS, '.originals');
const MAP_FILE = join(ORIGINALS, 'migration-map.json');
const RASTER_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const args = new Set(process.argv.slice(2));
const mode = args.has('--rollback') ? 'rollback' : args.has('--purge') ? 'purge' : args.has('--apply') ? 'apply' : 'dry-run';

// ---- helpers -------------------------------------------------------------

interface MapEntry {
  old: string;       // URL path before, e.g. /uploads/foo.jpg
  new: string;       // URL path after,  e.g. /uploads/foo.webp (same as old when converted in place)
  inPlace: boolean;  // true when an existing .webp was recompressed under the same name
}
type MigrationMap = Record<string, MapEntry>; // keyed by old URL path

const mb = (bytes: number) => `${(bytes / 1048576).toFixed(2)} MB`;
const toUrlPath = (file: string) => `/uploads/${relative(UPLOADS, file).split(sep).join('/')}`;
const fromUrlPath = (url: string) => join(UPLOADS, url.replace(/^\/uploads\//, ''));

async function* walk(dir: string): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue; // .originals, .DS_Store, .gitkeep
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

async function loadMap(): Promise<MigrationMap> {
  return existsSync(MAP_FILE) ? JSON.parse(await readFile(MAP_FILE, 'utf-8')) : {};
}

async function saveMap(map: MigrationMap): Promise<void> {
  await mkdir(ORIGINALS, { recursive: true });
  await writeFile(MAP_FILE, JSON.stringify(map, null, 2));
}

// ---- database: find and rewrite upload references --------------------------

interface Ref { collection: string; id: unknown; path: string; value: string }

function* findStrings(node: unknown, path: string[]): Generator<{ path: string[]; value: string }> {
  if (typeof node === 'string') {
    yield { path, value: node };
  } else if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) yield* findStrings(node[i], [...path, String(i)]);
  } else if (node && typeof node === 'object' && !(node as { _bsontype?: string })._bsontype && !(node instanceof Date)) {
    for (const [key, value] of Object.entries(node)) yield* findStrings(value, [...path, key]);
  }
}

// `exact`: the whole string is an upload path (image/video src). `textual`:
// a longer string that merely mentions /uploads/ (e.g. inside a paragraph).
async function collectRefs(): Promise<{ exact: Ref[]; textual: Ref[] }> {
  const db = mongoose.connection.db!;
  const exact: Ref[] = [];
  const textual: Ref[] = [];
  for (const { name } of await db.listCollections().toArray()) {
    for await (const doc of db.collection(name).find({})) {
      for (const { path, value } of findStrings(doc, [])) {
        if (!value.includes('/uploads/')) continue;
        const ref = { collection: name, id: doc._id, path: path.join('.'), value };
        (value.startsWith('/uploads/') && !/\s/.test(value) ? exact : textual).push(ref);
      }
    }
  }
  return { exact, textual };
}

async function rewriteRefs(rewrites: Map<string, string>): Promise<{ changed: number; failed: number }> {
  const db = mongoose.connection.db!;
  const { exact } = await collectRefs();
  let changed = 0;
  let failed = 0;
  for (const ref of exact) {
    const replacement = rewrites.get(ref.value);
    if (!replacement || replacement === ref.value) continue;
    // The filter includes the old value, so if the document changed since we read it, nothing is written.
    const result = await db.collection(ref.collection).updateOne(
      { _id: ref.id as never, [ref.path]: ref.value },
      { $set: { [ref.path]: replacement } },
    );
    if (result.modifiedCount === 1) changed++;
    else { failed++; console.error(`  ! could not update ${ref.collection} ${ref.path}`); }
  }
  return { changed, failed };
}

// ---- modes ------------------------------------------------------------------

async function convert(apply: boolean): Promise<void> {
  const map = await loadMap();
  let before = 0;
  let after = 0;
  let converted = 0;
  const skipped: string[] = [];
  const claimed = new Set<string>();          // target filenames already taken in this run
  const renamedFrom = new Set<string>();      // old URL paths that will point somewhere new

  console.log(apply ? 'APPLY: converting images...\n' : 'DRY RUN: nothing will be written.\n');

  for await (const file of walk(UPLOADS)) {
    const extension = extname(file).toLowerCase();
    if (!RASTER_EXTENSIONS.has(extension)) continue;

    const url = toUrlPath(file);
    try {
      const original = await readFile(file);
      const { width, height } = await sharp(original).metadata();

      if (await isAnimated(original)) { skipped.push(`${url} (animated)`); continue; }

      // WebP is already the target format. Re-encoding one that is within the size
      // limit would only lose quality, and skipping it makes re-runs harmless.
      if (extension === '.webp' && Math.max(width ?? 0, height ?? 0) <= MAX_DIMENSION) continue;

      const data = await toWebp(original);
      if (data.length >= original.length) { skipped.push(`${url} (would not get smaller)`); continue; }

      const inPlace = extension === '.webp';
      // basename() is case-sensitive, so strip the extension as it is actually spelled (.JPG, .Jpeg, ...).
      const target = inPlace ? file : join(dirname(file), `${basename(file, extname(file))}.webp`);
      if (!inPlace && (existsSync(target) || claimed.has(target))) { skipped.push(`${url} (${basename(target)} already exists)`); continue; }
      claimed.add(target);

      console.log(`${url.padEnd(48)} ${String(width).padStart(5)}x${String(height).padEnd(5)} ${mb(original.length).padStart(9)} -> ${mb(data.length).padStart(9)}`);
      before += original.length;
      after += data.length;
      converted++;
      if (!inPlace) renamedFrom.add(url);

      if (!apply) continue;

      const temp = `${target}.tmp`;
      await writeFile(temp, data);
      if (inPlace) {
        // Same name: save the original first, then swap atomically so the file is never missing.
        const saved = join(ORIGINALS, relative(UPLOADS, file));
        await mkdir(dirname(saved), { recursive: true });
        await copyFile(file, saved);
      }
      await rename(temp, target);
      map[url] = { old: url, new: toUrlPath(target), inPlace };
      await saveMap(map); // persisted after every file, so an interrupted run can be resumed
    } catch (err) {
      skipped.push(`${url} (could not process: ${err instanceof Error ? err.message : err})`);
    }
  }

  console.log(`\n${converted} image(s) to convert: ${mb(before)} -> ${mb(after)} (saves ${mb(before - after)})`);
  if (skipped.length) { console.log('Left untouched:'); skipped.forEach(s => console.log(`  - ${s}`)); }

  const { exact, textual } = await collectRefs();
  const missing = [...new Set(exact.map(r => r.value))].filter(v => !existsSync(fromUrlPath(v)));
  const affected = exact.filter(r => renamedFrom.has(r.value) || (map[r.value] && !map[r.value].inPlace));
  console.log(`\nDatabase: ${exact.length} upload reference(s), ${affected.length} of them point at files that change name.`);
  if (missing.length) console.log(`Already broken before this run (file missing on disk): ${missing.join(', ')}`);
  if (textual.length) console.log(`Note: ${textual.length} text value(s) mention /uploads/ inside longer text; these are NOT rewritten.`);

  if (!apply) { console.log('\nNothing was changed. Run again with --apply to do it.'); return; }

  // Step 2: rewrite database paths (originals are still in place, so nothing breaks meanwhile).
  const rewrites = new Map(Object.values(map).filter(e => !e.inPlace).map(e => [e.old, e.new]));
  const { changed, failed } = await rewriteRefs(rewrites);
  console.log(`\nDatabase: ${changed} reference(s) rewritten, ${failed} failed.`);

  // Step 3: verify, then and only then move the originals out of the served folder.
  const after2 = await collectRefs();
  const nowMissing = [...new Set(after2.exact.map(r => r.value))].filter(v => !existsSync(fromUrlPath(v)) && !missing.includes(v));
  if (failed || nowMissing.length) {
    console.error(`\nVERIFICATION FAILED. Originals were NOT moved. Missing after rewrite: ${nowMissing.join(', ') || '(none)'}`);
    process.exitCode = 1;
    return;
  }
  let moved = 0;
  for (const entry of Object.values(map)) {
    if (entry.inPlace) continue;
    const source = fromUrlPath(entry.old);
    if (!existsSync(source)) continue; // already moved by an earlier run
    const saved = join(ORIGINALS, relative(UPLOADS, source));
    await mkdir(dirname(saved), { recursive: true });
    await rename(source, saved);
    moved++;
  }
  console.log(`Verified: every referenced upload exists. ${moved} original(s) moved to ${ORIGINALS}`);
  console.log('Undo with --rollback; delete the saved originals with --purge --yes once you are happy.');
}

async function rollback(): Promise<void> {
  const map = await loadMap();
  const entries = Object.values(map);
  if (!entries.length) { console.log('Nothing to roll back (no migration map).'); return; }

  // Put the originals back first, so the old paths exist again before the database points at them.
  let restored = 0;
  for (const entry of entries) {
    const saved = join(ORIGINALS, relative(UPLOADS, fromUrlPath(entry.old)));
    if (!existsSync(saved)) { console.error(`  ! saved original missing: ${saved}`); continue; }
    await mkdir(dirname(fromUrlPath(entry.old)), { recursive: true });
    if (entry.inPlace) await copyFile(saved, fromUrlPath(entry.old));
    else await rename(saved, fromUrlPath(entry.old));
    restored++;
  }
  const { changed, failed } = await rewriteRefs(new Map(entries.filter(e => !e.inPlace).map(e => [e.new, e.old])));
  for (const entry of entries) if (!entry.inPlace) await rm(fromUrlPath(entry.new), { force: true });
  console.log(`Rolled back: ${restored} file(s) restored, ${changed} database reference(s) rewritten, ${failed} failed.`);
  if (failed || restored !== entries.length) { process.exitCode = 1; return; } // keep the map and originals for a retry
  await rm(ORIGINALS, { recursive: true, force: true });                       // everything is back: tidy up
}

async function purge(): Promise<void> {
  if (!existsSync(ORIGINALS)) { console.log('No saved originals to delete.'); return; }
  let total = 0;
  const sizes = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) await sizes(full); else total += (await stat(full)).size;
    }
  };
  await sizes(ORIGINALS);
  if (!args.has('--yes')) { console.log(`This would permanently delete ${ORIGINALS} (${mb(total)}). Re-run with --purge --yes to confirm.`); return; }
  await rm(ORIGINALS, { recursive: true, force: true });
  console.log(`Deleted ${ORIGINALS} (${mb(total)}).`);
}

async function main(): Promise<void> {
  if (!existsSync(UPLOADS)) throw new Error(`Uploads folder not found: ${UPLOADS}`);
  sharp.cache(false); // don't hold decoded images in memory between files
  if (mode === 'purge') return purge();

  await mongoose.connect(config.mongoUri);
  try {
    if (mode === 'rollback') await rollback();
    else await convert(mode === 'apply');
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
