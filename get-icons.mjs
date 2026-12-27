// Downloads the part icons in the wiki's Icons category: node get-icons.mjs <empty folder for the originals>
// Writes the originals there, plus found.json: item id -> file name.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile), out = path.resolve(process.argv[2]), here = path.dirname(fileURLToPath(import.meta.url));
const FANDOM = 'https://satisfactory.fandom.com/api.php', OFFICIAL = 'https://satisfactory.wiki.gg/api.php';
const get = async (url, file) => (await run('curl', ['-sSfL', '-m', '40', '--retry', '3', '--retry-delay', '2', '-A', 'planner-icons/1.0', url, ...(file ? ['-o', file] : [])], { maxBuffer: 5e7 })).stdout;
const ITEMS = new Function(fs.readFileSync(path.join(here, 'src/data.js'), 'utf8') + ';return ITEMS')();

const ask = async (params, api = FANDOM) => {
  const pages = [];
  for (let more = {}; more;) {
    const r = JSON.parse(await get(`${api}?${new URLSearchParams({ action: 'query', format: 'json', ...params, ...more })}`));
    pages.push(...Object.values(r.query?.pages || {}));
    more = r.continue;
  }
  return pages;
};
const INFO = { prop: 'imageinfo', iiprop: 'url|size|mime', iilimit: '1' };
const files = new Map();
// Real game icons are 256 x 256. Other sizes on the wiki are placeholders and screenshots.
const keep = (pages, from) => { for (const p of pages) if (p.imageinfo && p.title && p.imageinfo[0].width === 256 && p.imageinfo[0].height === 256) files.set(p.title.replace(/^File:/, ''), { from, ...p.imageinfo[0] }); };
// The parts sit in two groups inside the Icons category.
for (const c of ['Category:Item icons', 'Category:Fluid icons', 'Category:Icons']) keep(await ask({ generator: 'categorymembers', gcmtitle: c, gcmtype: 'file', gcmlimit: '500', ...INFO }), c);
console.log(files.size, 'icons in the category and its item and fluid groups');
const norm = s => s.toLowerCase().replace(/\.(png|webp|jpe?g|gif|svg)$/, '').replace(/\bicon\b/g, '').replace(/[^a-z0-9]/g, '');
const found = {};
const match = () => {
  const byName = new Map([...files.keys()].map(f => [norm(f), f]));
  for (const [id, [name]] of Object.entries(ITEMS)) {
    const n = norm(name), hit = [n, n + 's', n.replace(/s$/, '')].map(k => byName.get(k)).find(Boolean);
    if (hit) found[id] ??= hit;
  }
  return Object.entries(ITEMS).filter(([id]) => !found[id]).map(([, i]) => i[0]);
};
// Newer icons are on the wiki but were never put in the category, so look those up by name.
let missing = match();
console.log('not in the category:', missing.join(', ') || 'none');
for (const [from, api] of [['Fandom, by name', FANDOM], ['official wiki', OFFICIAL]]) {
  for (let i = 0; i < missing.length; i += 40) keep(await ask({ titles: missing.slice(i, i + 40).map(n => `File:${n}.png`).join('|'), ...INFO }, api), from);
  missing = match();
  console.log(`after ${from}, still missing:`, missing.join(', ') || 'none');
}
const jobs = Object.entries(found);
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let j; (j = jobs.shift());) await get(files.get(j[1]).url, path.join(out, j[0] + '.img'));
}));
fs.writeFileSync(path.join(out, 'files.json'), JSON.stringify(Object.fromEntries(Object.entries(found).map(([id, f]) => [id, { file: f, ...files.get(f) }])), null, 1));
fs.writeFileSync(path.join(out, 'found.json'), JSON.stringify(found, null, 1));
console.log(Object.keys(found).length, 'matched; no file for:', missing.join(', ') || 'none');
