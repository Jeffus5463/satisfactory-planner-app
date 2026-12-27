// Downloads the machine pictures from the wikis: node get-machines.mjs <empty folder for the originals>
// Writes the originals there, plus files.json: machine -> file name and address.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile), out = path.resolve(process.argv[2]);
const FANDOM = 'https://satisfactory.fandom.com/api.php', OFFICIAL = 'https://satisfactory.wiki.gg/api.php';
const MACHINES = ['Smelter', 'Constructor', 'Assembler', 'Foundry', 'Refinery', 'Packager', 'Manufacturer', 'Blender', 'Particle Accelerator', 'Converter', 'Quantum Encoder', 'Miner Mk.1', 'Miner Mk.2', 'Miner Mk.3', 'Water Extractor', 'Oil Extractor', 'Resource Well Extractor', 'Biomass Burner', 'Coal Generator', 'Fuel Generator', 'Nuclear Power Plant', 'Geothermal Generator'];
// Fandom has only a question mark for the Converter and a photo of the Quantum Encoder.
const NOT_ON_FANDOM = ['Converter', 'Quantum Encoder'];
const get = async (url, file) => (await run('curl', ['-sSfL', '-m', '40', '--retry', '3', '--retry-delay', '2', '-A', 'planner-icons/1.0', url, ...(file ? ['-o', file] : [])], { maxBuffer: 5e7 })).stdout;
const found = {};
for (const [from, api, names] of [['Fandom', FANDOM, MACHINES.filter(n => !NOT_ON_FANDOM.includes(n))], ['official wiki', OFFICIAL, NOT_ON_FANDOM]]) {
  const r = JSON.parse(await get(`${api}?${new URLSearchParams({ action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'url|size|mime', titles: names.map(n => `File:${n}.png`).join('|') })}`));
  for (const p of Object.values(r.query.pages)) if (p.imageinfo) found[p.title.replace(/^File:|\.png$/g, '')] = { from, ...p.imageinfo[0] };
}
await Promise.all(Object.entries(found).map(([name, f]) => get(f.url, path.join(out, name + '.img'))));
fs.writeFileSync(path.join(out, 'files.json'), JSON.stringify(found, null, 1));
for (const n of MACHINES) console.log(n, found[n] ? `${found[n].from} ${found[n].width}x${found[n].height} ${found[n].mime}` : 'NOT FOUND');
