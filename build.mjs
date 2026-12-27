// Joins the files in src/ into one page: node build.mjs
// src/icons.json and src/machines.json give the order of the pictures in icons.webp and machines.webp.
// Without the first the drawn pictures are used, and without the second machines have no picture.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url)), read = f => fs.readFileSync(dir + 'src/' + f, 'utf8');
const order = f => fs.existsSync(dir + 'src/' + f) ? read(f) : '[]';
const js = [`let PHOTOS = ${order('icons.json')}, MACHINES = ${order('machines.json')};`, ...['data.js', 'pictures.js', 'planner.js', 'layout.js', 'app.js', 'board.js', 'projects.js'].map(read)].join('\n');
fs.writeFileSync(dir + 'index.html', read('page.html').replace('/*STYLE*/', () => read('style.css')).replace('/*SCRIPT*/', () => js));
