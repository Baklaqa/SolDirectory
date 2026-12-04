/**
 * Makes the smaller WebP copies of the banner photos that pages actually download (PageSpeed: the originals are up to 600 KB and far
 * larger than they are shown). Runs before every dev server and build. The copies are not committed (.gitignore); a copy that is
 * newer than its original is left alone, so later runs take a second.
 *
 * Keep WIDTHS the same as src/lib/bannerImg.ts.
 */
import { mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const WIDTHS = [480, 800, 1200, 1600];
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public/images/banners');
const out = path.join(dir, 'w');
await mkdir(out, { recursive: true });

let made = 0;
for (const name of await readdir(dir)) {
  if (!name.endsWith('.jpg')) continue;
  const source = path.join(dir, name);
  const changed = (await stat(source)).mtimeMs;
  for (const width of WIDTHS) {
    const target = path.join(out, `${name.slice(0, -4)}-${width}.webp`);
    const existing = await stat(target).catch(() => null);
    if (existing && existing.mtimeMs >= changed) continue;
    await sharp(source).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 70 }).toFile(target);
    made += 1;
  }
}
console.log(`[banner-variants] ${made} copies written.`);
