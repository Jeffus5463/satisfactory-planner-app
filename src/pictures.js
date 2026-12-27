// Small drawn pictures for parts. Each one is a 64x64 drawing tinted with the part's colour.
const shade = (hex, k) => '#' + [1, 3, 5].map(i => {
  const v = parseInt(hex.slice(i, i + 2), 16);
  const t = k < 0 ? v * (1 + k) : v + (255 - v) * k;
  return Math.round(t).toString(16).padStart(2, '0');
}).join('');
const poly = (pts, f) => `<path d="M${pts}z" fill="${f}"/>`;
const line = (d, s, w, cap = 'round') => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
const ring = (x, y, r, f, s = 'none', w = 0) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
const oval = (x, y, a, b, f, s = 'none', w = 0) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" stroke="${s}" stroke-width="${w}"/>`;
const box = (x, y, w, h, f, r = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"/>`;
// A block seen from above: top, left and right faces.
const cube = (x, y, w, h, t, [c, l, d]) =>
  poly(`${x} ${y}L${x + w} ${y - h}L${x + 2 * w} ${y}L${x + w} ${y + h}`, l) +
  poly(`${x} ${y}L${x + w} ${y + h}V${y + h + t}L${x} ${y + t}`, c) +
  poly(`${x + 2 * w} ${y}L${x + w} ${y + h}V${y + h + t}L${x + 2 * w} ${y + t}`, d);

const DRAW = {
  ore: (c, l, d) => poly('6 48L14 30L28 28L36 46L28 56L10 56', c) + poly('14 30L28 28L24 42L12 44', l) + poly('30 50L36 24L50 18L60 38L54 56L34 56', c) + poly('36 24L50 18L48 34L38 38', l) + poly('48 34L60 38L54 56L44 54', d) + poly('24 42L36 46L28 56L20 54', d),
  ingot: (c, l, d) => poly('8 40L18 26L50 18L58 30L56 42L22 54L8 50', c) + poly('18 26L50 18L56 28L24 38', l) + poly('24 38L56 28L56 42L22 54', d) + line('27 34L46 28.5'.replace(/^/, 'M'), shade(l, .35), 2.5),
  plate: (c, l, d) => cube(4, 34, 28, 15, 6, [c, l, d]) + cube(4, 25, 28, 15, 5, [c, shade(l, .12), d]),
  rplate: (c, l, d) => cube(4, 32, 28, 16, 9, [c, l, d]) + line('M18 24L46 40M46 24L18 40', d, 5, 'butt') + [[14, 32], [32, 22], [50, 32], [32, 42]].map(p => oval(p[0], p[1], 3.4, 2.4, '#4b525a')).join(''),
  sheet: (c, l, d) => [42, 36, 30, 24].map(y => cube(5, y, 27, 14, 2, [c, l, d])).join(''),
  rod: (c, l, d) => [[0, 8], [10, 0], [16, 14]].map(([x, y]) => line(`M${10 + x} ${42 + y}L${36 + x} ${10 + y}`, d, 8) + line(`M${9 + x} ${41 + y}L${35 + x} ${9 + y}`, l, 4)).join(''),
  screw: (c, l, d) => [[0, 0], [22, 12]].map(([x, y]) => `<g transform="translate(${x} ${y}) rotate(-18 22 28)">` + box(17, 18, 10, 30, c, 1) + poly('17 48L27 48L22 55', d) + [22, 28, 34, 40].map(v => line(`M16 ${v + 3}L28 ${v}`, d, 2.4)).join('') + oval(22, 16, 12, 6.5, d) + oval(22, 14, 12, 6.5, l) + line('M16 14H28M22 11V17', d, 2.2) + '</g>').join(''),
  wire: (c, l, d) => oval(32, 46, 24, 10, d) + [44, 38, 32, 26, 20].map((y, i) => oval(32, y, 23, 9.5, 'none', i % 2 ? c : l, 5)).join('') + oval(32, 20, 9, 3.5, d),
  cable: (c, l, d) => line('M12 46C4 20 34 8 46 22S36 52 24 42S30 24 40 32', c, 7) + line('M12 45C5 21 34 10 45 22', shade(l, .1), 2) + `<g transform="rotate(-10 12 50)">` + box(5, 44, 14, 12, '#d98a3a') + line('M9 56V61M15 56V61', '#8d959d', 3, 'butt') + '</g>',
  pipe: (c, l, d) => [[0, 9], [12, -4]].map(([x, y]) => line(`M${12 + x} ${42 + y}L${38 + x} ${18 + y}`, c, 14, 'butt') + line(`M${10 + x} ${39 + y}L${36 + x} ${15 + y}`, l, 4, 'butt') + `<g transform="rotate(47 ${38 + x} ${18 + y})">` + oval(38 + x, 18 + y, 7, 5, l) + oval(38 + x, 18 + y, 4, 2.8, '#20252a') + '</g>').join(''),
  beam: (c, l, d) => poly('6 40L38 14L58 20L26 48', l) + poly('6 40L26 48V54L6 46', c) + poly('14 46L20 48V58L14 56', d) + poly('26 48L58 20V26L26 54', d) + poly('4 54L28 62V66L4 58', c) + poly('28 62L60 34V38L28 66', d) + poly('20 52L54 26V34L20 60', c),
  ebeam: (c, l, d) => cube(5, 32, 27, 15, 16, [c, l, d]) + poly('20 25L32 18L44 25L32 32', '#66788a') + poly('26 25L32 21.5L38 25L32 28.5', '#3d4a57'),
  bag: (c, l, d) => `<path d="M12 22C10 14 20 8 32 8S54 14 52 22L55 50C54 58 44 58 32 58S10 58 9 50z" fill="${c}"/><path d="M12 22C20 28 44 28 52 22C53 14 44 8 32 8S11 14 12 22z" fill="${l}"/>` + box(20, 34, 24, 14, d, 2) + line('M24 41H40', l, 3),
  frame: (c, l, d) => line('M10 22L32 12L54 22V46L32 57L10 46z', d, 6) + line('M10 22L32 32L54 22M32 32V57', c, 6) + line('M10 22L32 12L54 22', l, 4) + [[10, 22], [54, 22], [32, 32], [32, 12]].map(p => ring(p[0], p[1], 4.5, l)).join(''),
  hframe: (c, l, d) => cube(8, 21, 24, 12, 25, [shade(d, -.25), d, shade(d, -.4)]) + line('M8 21L32 33L56 21L32 9zM8 21V46L32 58L56 46V21M32 33V58', c, 6) + line('M12 27L28 51M52 27L36 51', l, 4) + line('M8 21L32 9L56 21', l, 3.5),
  rotor: (c, l, d) => [0, 60, 120, 180, 240, 300].map(a => `<path d="M32 32C24 22 28 8 40 6C44 14 40 26 32 32z" fill="${a % 120 ? c : l}" transform="rotate(${a} 32 32)"/>`).join('') + ring(32, 32, 9, d) + ring(32, 32, 5, '#d98a3a') + ring(32, 32, 2, '#3a2a18'),
  stator: (c, l, d) => ring(32, 32, 24, 'none', '#5e6b77', 8) + [0, 60, 120, 180, 240, 300].map(a => `<g transform="rotate(${a} 32 32)">` + box(26, 11, 12, 13, c, 2) + line('M27 15H37M27 20H37', l, 2) + '</g>').join('') + ring(32, 32, 7, 'none', d, 2),
  motor: (c, l, d) => box(8, 20, 36, 28, c, 5) + box(8, 20, 36, 8, l, 4) + [16, 23, 30, 37].map(x => box(x, 22, 3, 24, d, 1)).join('') + box(42, 26, 8, 16, '#66717c', 2) + box(50, 31, 10, 6, '#aab4bd', 1) + box(12, 48, 28, 6, '#4b525a', 1) + box(18, 12, 14, 9, '#4b525a', 2),
  fins: (c, l, d) => box(8, 44, 48, 10, d, 2) + [10, 18, 26, 34, 42, 50].map((x, i) => box(x, 12, 5, 33, i % 2 ? c : l, 1)).join(''),
  battery: (c, l, d) => box(12, 16, 40, 38, '#4b525a', 4) + box(16, 26, 32, 24, c, 2) + box(18, 9, 8, 8, '#9aa3ad', 1) + box(38, 9, 8, 8, '#9aa3ad', 1) + poly('34 28L25 40H31L29 48L39 36H33', '#23282d'),
  casing: (c, l, d) => cube(6, 24, 26, 14, 20, [c, shade(d, -.35), d]) + poly('12 24L32 13.5L52 24L32 34.5', shade(d, -.5)) + line('M6 24L32 10L58 24', l, 3),
  trigon: (c, l, d) => poly('32 6L58 52L6 52', d) + poly('32 14L50 47L14 47', c) + poly('32 14L32 36L14 47', l) + ring(32, 38, 5, d),
  module: (c, l, d) => cube(6, 22, 26, 13, 24, ['#59636d', '#848f99', '#454d56']) + poly('15 22L32 13.5L49 22L32 30.5', c) + poly('10 30L28 39V50L10 41', c) + poly('10 30L28 39V42L10 33', l) + ring(44, 40, 5, d) + ring(44, 40, 2.4, l),
  rocket: (c, l, d) => `<path d="M32 4C44 14 46 30 43 46H21C18 30 20 14 32 4z" fill="${c}"/><path d="M32 4C22 14 19 30 21 46H29C27 30 27 14 32 4z" fill="${l}"/>` + poly('21 34L10 50L21 48', '#d9572e') + poly('43 34L54 50L43 48', '#b8431f') + ring(33, 24, 5, '#3f86cc') + poly('25 48H39L32 62', '#f2a33c'),
  orb: (c, l, d) => ring(32, 32, 24, d) + ring(31, 31, 20, c) + `<path d="M14 26C20 12 38 10 46 20C36 18 24 20 14 26z" fill="${l}"/>` + line('M9 36C22 46 44 46 55 34', shade(l, .3), 3),
  blocks: (c, l, d) => cube(4, 42, 14, 7, 9, [c, l, d]) + cube(32, 42, 14, 7, 9, [c, l, d]) + cube(18, 24, 14, 7, 9, [c, l, d]),
  tyre: (c, l, d) => [46, 36, 26].map(y => oval(32, y, 25, 11, c) + oval(32, y - 3, 25, 11, shade(l, .06)) + oval(32, y - 3, 11, 4.5, '#141618')).join(''),
  powder: (c, l, d) => `<path d="M4 54C12 46 20 22 32 20S52 46 60 54z" fill="${c}"/><path d="M32 20C22 22 16 40 8 51C20 46 28 34 32 20z" fill="${l}"/>` + [[26, 42], [38, 36], [44, 48], [18, 49], [33, 50], [36, 27]].map(p => ring(p[0], p[1], 2, d)).join(''),
  drop: (c, l, d) => `<path d="M32 5C44 22 52 30 52 41A20 20 0 0 1 12 41C12 30 20 22 32 5z" fill="${c}"/><path d="M52 41A20 20 0 0 1 17 53C34 54 44 42 40 17C47 27 52 33 52 41z" fill="${d}"/><path d="M20 40C20 33 24 28 28 22" fill="none" stroke="${l}" stroke-width="4.5" stroke-linecap="round"/>`,
  cloud: (c, l, d) => ring(20, 38, 14, c) + ring(44, 38, 13, d) + ring(33, 27, 16, c) + box(18, 38, 28, 14, c, 6) + ring(28, 24, 9, l),
  crystal: (c, l, d) => poly('14 54L10 32L18 20L25 34L24 54', c) + poly('18 20L25 34L24 54L18 54', d) + poly('24 56L22 24L33 6L43 24L41 56', c) + poly('33 6L43 24L41 56L33 56', d) + poly('22 24L33 6L31 28L30 50', l) + poly('41 54L44 36L51 28L56 38L53 54', c) + poly('44 36L51 28L49 50', l),
  gem: (c, l, d) => poly('6 26L18 12H46L58 26L32 56', c) + poly('18 12H46L40 26H24', l) + poly('40 26L58 26L32 56', d) + poly('24 26H40L32 56', shade(c, .25)),
  shard: (c, l, d) => poly('24 58L18 24L34 4L44 26L36 60', c) + poly('34 4L44 26L36 60L32 30', d) + poly('18 24L34 4L30 34L27 50', l),
  circuit: (c, l, d) => cube(4, 30, 28, 16, 5, [c, shade(c, .08), d]) + poly('24 30L33 25L42 30L33 35', '#23282d') + line('M12 30L22 24.5M18 35L25 31M32 42L38 38M42 24L47 27.5M22 38L28 41', l, 2.2) + [[14, 28], [46, 34], [32, 18]].map(p => oval(p[0], p[1], 2.6, 1.8, '#e0b84a')).join(''),
  chip: (c, l, d) => [16, 25, 34, 43].map(v => line(`M${v + 2} 6V58M6 ${v + 2}H58`, '#9aa3ad', 3, 'butt')).join('') + box(12, 12, 40, 40, '#2d3339', 4) + box(19, 19, 26, 26, c, 3) + box(19, 19, 26, 8, l, 3),
  computer: (c, l, d) => box(6, 8, 52, 38, '#4b525a', 4) + box(11, 13, 42, 27, shade(d, -.4), 2) + line('M16 20H34M16 27H42M16 34H28', l, 3) + box(26, 46, 12, 6, '#373d43', 0) + box(16, 51, 32, 6, c, 2),
  radio: (c, l, d) => box(8, 22, 48, 34, c, 5) + box(8, 22, 48, 8, l, 4) + ring(24, 43, 9, '#2d3339') + ring(24, 43, 4.5, d) + box(38, 36, 13, 5, '#e0b84a', 1) + box(38, 45, 13, 5, '#2d3339', 1) + line('M46 22L54 5', '#8d959d', 3),
  frod: (c, l, d) => [14, 30].map((x, i) => box(x, 8 + i * 4, 14, 46, '#7c8791', 5) + box(x, 18 + i * 4, 14, 26, c, 0) + box(x + 2, 18 + i * 4, 4, 26, l, 0) + box(x + 3, 4 + i * 4, 8, 5, '#4b525a', 1)).join('') + '',
  cell: (c, l, d) => box(14, 10, 36, 46, '#6a747e', 8) + box(20, 19, 24, 28, c, 4) + box(23, 21, 6, 24, l, 3) + box(12, 8, 40, 8, '#4b525a', 3) + box(12, 50, 40, 8, '#4b525a', 3),
  can: (c, l, d) => box(12, 16, 40, 42, c, 5) + box(12, 16, 12, 42, l, 5) + line('M22 28L42 50M42 28L22 50', d, 4) + box(16, 8, 12, 9, '#4b525a', 2) + line('M34 14C38 6 48 8 48 16', d, 4),
  tank: (c, l, d) => box(18, 14, 28, 46, c, 12) + box(21, 18, 7, 36, l, 3.5) + box(26, 5, 12, 10, '#4b525a', 2) + line('M22 9H42', '#8d959d', 4) + box(18, 34, 28, 6, d, 0),
  slug: (c, l, d) => `<path d="M6 50C8 34 20 34 26 26S46 8 54 16S54 34 48 42S34 56 6 50z" fill="${c}"/><path d="M12 46C20 36 34 34 46 18" fill="none" stroke="${l}" stroke-width="5" stroke-linecap="round"/>` + ring(48, 20, 2.5, d),
  remains: (c, l, d) => `<path d="M8 44C6 28 20 16 34 18S58 32 56 44S40 56 28 54S10 54 8 44z" fill="${c}"/><path d="M14 38C18 26 30 22 40 26" fill="none" stroke="${l}" stroke-width="5" stroke-linecap="round"/>` + poly('46 22L54 8L56 28', d) + ring(44, 38, 3, d),
  leaf: (c, l, d) => `<path d="M8 56C6 26 24 8 58 8C58 40 38 56 8 56z" fill="${c}"/>` + line('M8 56L46 20M22 43V28M32 33V20M26 39H42', l, 3),
  log: (c, l, d) => line('M16 44L46 22', c, 22, 'butt') + line('M12 38L42 16', d, 3) + oval(17, 43, 9, 12, l) + oval(17, 43, 5, 7, 'none', d, 2),
  roll: (c, l, d) => box(16, 14, 34, 38, c, 0) + oval(16, 33, 8, 19, d) + oval(50, 33, 8, 19, l) + oval(50, 33, 3.5, 8, d) + line('M24 20V46M32 18V48', l, 2),
  ammo: (c, l, d) => [10, 26, 42].map(x => box(x, 26, 12, 32, '#d8b04a', 2) + `<path d="M${x} 27C${x} 16 ${x + 4} 9 ${x + 6} 6C${x + 8} 9 ${x + 12} 16 ${x + 12} 27z" fill="${c}"/>` + box(x + 2, 29, 3, 26, '#f0d68a', 1)).join(''),
  bolt: (c, l, d) => `<path d="M37 5L13 36H28L23 61L51 27H35L43 5z" fill="${c}" stroke="#3b2a08" stroke-width="5" stroke-linejoin="round" paint-order="stroke"/>` + poly('37 5L13 36H20L41 10L43 5', l) + poly('28 36L23 61L51 27H44L30 45', d),
  bomb: (c, l, d) => ring(32, 36, 21, '#4b525a') + line('M12 36H52', c, 9, 'butt') + line('M20 24C24 19 30 18 34 19', '#8d959d', 4) + box(26, 7, 12, 10, d, 2) + ring(32, 36, 5, l)
};
const picture = (id, size = 40) => {
  const k = PHOTOS.indexOf(id);
  if (k >= 0) return `<i class="pic photo" style="width:${size}px;height:${size}px;background-position:${k % 13 / 12 * 100}% ${Math.floor(k / 13) / (Math.ceil(PHOTOS.length / 13) - 1) * 100}%"></i>`;
  const [name, kind, c] = ITEMS[id];
  return `<svg class="pic" viewBox="0 0 64 68" width="${size}" height="${size}" aria-hidden="true">${DRAW[kind](c, shade(c, .32), shade(c, -.32))}</svg>`;
};
// Machines come from a sheet of their own, 6 in a row.
const machinePic = (name, size = 40) => {
  const k = MACHINES.indexOf(name);
  return k < 0 ? '' : `<i class="pic machine" title="${name}" style="width:${size}px;height:${size}px;background-position:${k % 6 / 5 * 100}% ${Math.floor(k / 6) / (Math.ceil(MACHINES.length / 6) - 1) * 100}%"></i>`;
};
