// The planner's maths. No page code in here, so it can be tested on its own.
const EPS = 0.005;
const MAX_CLOCK = 2.5;
const SLOOP_SLOTS = ['Smelter', 'Constructor', 'Assembler', 'Foundry', 'Refinery', 'Converter', 'Manufacturer', 'Blender', 'Particle Accelerator', 'Quantum Encoder'];
const round = (n, d = 4) => +n.toFixed(d);
const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };

const RECIPE = {};
for (const [id, name, alt, building, mw, ins, outs] of RECIPES) {
  RECIPE[id] = { id, name, alt: !!alt, building, mw, ins, outs, item: outs[0][0], base: outs[0][1] };
}
const ALL = Object.values(RECIPE);
const ordinary = r => r.building !== 'Packager' && r.building !== 'Converter';
const isRaw = {};
for (const id in ITEMS) isRaw[id] = !!ITEMS[id][4] || !ALL.some(r => r.outs.some(o => o[0] === id));

// The recipe to suggest for a part when nothing on the board makes it yet.
const DEFAULT = {};
for (const id in ITEMS) {
  if (isRaw[id]) continue;
  const all = ALL.filter(r => r.item === id), main = all.filter(ordinary);
  DEFAULT[id] = main.find(r => !r.alt && r.name === ITEMS[id][0]) || main.find(r => !r.alt) || main[0] || all[0]
    || ALL.find(r => r.outs.some(o => o[0] === id));
}

// Power for a clock speed: faster machines draw more than their share.
const CURVE = 1.321928;
// What digging costs in MW, on normal nodes. Nitrogen wells are left out, because one well feeds many extractors.
const MINED = ['OreIron', 'OreCopper', 'Stone', 'Coal', 'OreGold', 'RawQuartz', 'Sulfur', 'OreBauxite', 'OreUranium', 'SAM'];
const PUMP_MW = { Water: 20, LiquidOil: 40, NitrogenGas: 0 };
// What one miner or extractor gives at 100%: on every kind of node, and on a normal one.
const ORE = [30, 60, 120, 240, 480], SPEEDS = { Water: [120], LiquidOil: [60, 120, 240], NitrogenGas: [30, 60, 120] };
const USUAL = { Water: [120], LiquidOil: [120], NitrogenGas: [60] };
const speedsOf = item => MINED.includes(item) ? ORE : SPEEDS[item];
// The output of a group at 100%. It is kept once the clock has been moved, and worked out from the output until then.
const digBase = (item, w) => {
  const all = speedsOf(item);
  if (!all) return 0;
  if (all.includes(w.base)) return w.base;
  if (all.includes(w.out)) return w.out;
  const usual = USUAL[item] || [60, 120, 240], top = usual.at(-1);
  return usual.find(b => w.out <= b) || (w.out <= top * MAX_CLOCK ? top : all.at(-1));
};
const digMw = (item, w) => {
  const base = digBase(item, w);
  return base && w.out > 0 ? (PUMP_MW[item] ?? (base <= 60 ? 5 : base <= 120 ? 15 : 45)) * (w.out / base) ** CURVE : 0;
};
// Every step of 50% above 100% takes a power shard, up to three.
const shardsOf = clock => Math.max(0, Math.min(3, Math.ceil((clock - 1) / .5 - 1e-6)));

const clockOf = (r, row) => row.out / (r.base * (row.s ? 2 : 1));
const totalOf = rows => rows.reduce((t, w) => t + w.n * w.out, 0);

const mwOf = (r, w, clock = clockOf(r, w)) => r.mw * clock ** CURVE * (w.s ? 4 : 1);

// Everything one card makes, uses and draws.
const run = card => {
  if (card.item) return { ins: [], outs: [[card.item, totalOf(card.rows)]], machines: card.item === 'Power' ? card.rows.reduce((t, w) => t + w.n, 0) : 0, mw: card.rows.reduce((t, w) => t + w.n * digMw(card.item, w), 0) };
  const r = RECIPE[card.recipe];
  const made = totalOf(card.rows) / r.base;
  const fed = card.rows.reduce((t, w) => t + w.n * clockOf(r, w), 0);
  return {
    ins: r.ins.map(([i, v]) => [i, v * fed]),
    outs: r.outs.map(([i, v]) => [i, v * made]),
    machines: card.rows.reduce((t, w) => t + w.n, 0),
    mw: card.rows.reduce((t, w) => t + w.n * mwOf(r, w), 0)
  };
};

// Machines are always topped up at full speed: slow ones go to 100% first, then whole machines are added.
const fullOut = (r, w) => r.base * (w.s ? 2 : 1);
// The output of one machine at 100%, or 0 where the clock cannot be changed.
const atFull = (card, w) => card.item ? digBase(card.item, w) : fullOut(RECIPE[card.recipe], w);
const isSlow = (r, w) => w.out < fullOut(r, w) - EPS;
// What a card would gain with every machine at 100%, counted in machines.
const slowRoom = card => {
  const r = RECIPE[card.recipe];
  return card.rows.reduce((t, w) => t + (isSlow(r, w) ? w.n * (fullOut(r, w) - w.out) : 0), 0) / r.base;
};
// The power it takes to run them all at 100%.
const slowMw = card => {
  const r = RECIPE[card.recipe];
  return card.rows.reduce((t, w) => t + (isSlow(r, w) ? w.n * (mwOf(r, w, 1) - mwOf(r, w)) : 0), 0);
};
const makes = (r, item) => r.outs.find(o => o[0] === item)?.[1] || 0;

// Balance the board, then walk back from the goals to find what is still missing.
const solve = plan => {
  const made = {}, used = {}, runs = {}, sourced = new Set();
  let machines = 0, mw = 0, shards = 0;
  const buildings = {};
  for (const card of plan.cards) {
    const x = runs[card.id] = run(card);
    x.ins.forEach(([i, v]) => add(used, i, v));
    x.outs.forEach(([i, v]) => add(made, i, v));
    machines += x.machines; mw += x.mw;
    card.rows.forEach(w => { const full = atFull(card, w); if (full) shards += w.n * shardsOf(w.out / full); });
    if (card.item) sourced.add(card.item);
    if (x.machines) add(buildings, card.item ? 'Geothermal Generator' : RECIPE[card.recipe].building, x.machines);
  }
  // Resources with no card of their own come from miners and extractors at 120 a minute.
  const dug = all => Object.keys(all).reduce((t, i) => t + (isRaw[i] && !sourced.has(i) && all[i] > EPS ? Math.ceil(all[i] / 120 - 1e-6) * digMw(i, { out: 120 }) : 0), 0);
  let grid = mw;
  mw += dug(used);
  // Power is only balanced once something makes it or a goal asks for it.
  const powered = 'Power' in made || plan.goals.some(g => g.item === 'Power');
  let live = powered;
  if (powered) used.Power = mw;
  const want = { ...used }, have = { ...made }, missing = {};
  plan.goals.forEach(g => { add(want, g.item, g.rate); if (g.item === 'Power') grid += g.rate; });
  const queue = Object.keys(want);
  for (let i = 0; queue.length && i < 20000; i++) {
    const item = queue.shift();
    if (item === 'Power') want.Power = grid + dug(want);
    const gap = (want[item] || 0) - (have[item] || 0);
    if (gap < EPS || isRaw[item]) continue;
    const card = plan.cards.find(c => c.recipe && RECIPE[c.recipe].item === item) || plan.cards.find(c => c.recipe === DEFAULT[item].id);
    const r = card ? RECIPE[card.recipe] : DEFAULT[item];
    const m = missing[r.id] ||= { recipe: r.id, item, built: !!card, speed: 0, n: 0 };
    let units = gap / makes(r, item);
    // The machines added run at 100%, so the parts they ask for are counted at 100% too.
    const room = card && !m.speed ? slowRoom(card) : 0;
    if (room > 1e-6) { m.speed = room; units = Math.max(0, units - room); }
    const n = Math.ceil(units - 1e-4);
    m.n += n;
    r.outs.forEach(([o, v]) => add(have, o, v * (n + room)));
    r.ins.forEach(([o, v]) => { add(want, o, v * (n + room)); queue.push(o); });
    grid += r.mw * n + (room > 1e-6 ? slowMw(card) : 0);
    if (makes(r, 'Power')) live = true;
    if (live) queue.push('Power');
  }
  const left = {};
  for (const i of new Set([...Object.keys(made), ...Object.keys(used)])) left[i] = (made[i] || 0) - (used[i] || 0);
  // What is left once the goals have taken their share.
  const free = { ...left };
  plan.goals.forEach(g => add(free, g.item, -g.rate));
  // Raw resources with no card of their own are counted up, never short.
  const autos = Object.keys(want).filter(i => isRaw[i] && !sourced.has(i) && want[i] > EPS);
  const onBoard = new Set(plan.cards.map(c => c.recipe)), ghosts = [];
  for (const m of Object.values(missing)) {
    m.amount = (m.n + m.speed) * RECIPE[m.recipe].base;
    // What the rest of the board needs from it, before rounding up to whole machines.
    m.need = Math.max(0, want[m.item] - have[m.item] + (m.n + m.speed) * makes(RECIPE[m.recipe], m.item));
    m.spare = Math.max(0, have[m.item] - want[m.item]);
    if (!onBoard.has(m.recipe)) ghosts.push(m);
  }
  return { made, used, want, left, free, runs, machines, mw, shards, powered, buildings, autos, missing, ghosts, sourced };
};

const isShort = (s, item) => !s.autos.includes(item) && (s.left[item] || 0) < -EPS;
const haveSet = (plan, s) => {
  const set = new Set(s.autos.filter(i => s.used[i] > EPS));
  for (const c of plan.cards) (c.item ? [[c.item]] : RECIPE[c.recipe].outs).forEach(o => set.add(o[0]));
  return set;
};

// Parts that run short anywhere behind a given part.
const shortBehind = (plan, s, item, seen = new Set(), out = new Set()) => {
  if (seen.has(item)) return out;
  seen.add(item);
  for (const c of plan.cards) if (c.recipe && RECIPE[c.recipe].outs.some(o => o[0] === item)) for (const [i] of RECIPE[c.recipe].ins) {
    if (isShort(s, i)) out.add(i);
    shortBehind(plan, s, i, seen, out);
  }
  return out;
};

// How many machines at 100% the spare parts on the board could feed.
const enoughFor = (s, r) => Math.max(0, Math.min(...r.ins.map(([i, v]) => s.autos.includes(i) ? Infinity : (s.free[i] || 0) / v)));

// Every part that can be reached from what is on the board, with how many steps away it is.
const reachable = (have, alts) => {
  const steps = {};
  have.forEach(i => { steps[i] = 0; });
  const pool = ALL.filter(r => r.ins.length && ordinary(r) && (alts || !r.alt));
  for (let step = 1, found = true; found; step++) {
    found = false;
    const next = [];
    for (const r of pool) if (r.ins.every(i => i[0] in steps)) for (const o of r.outs) if (!(o[0] in steps)) next.push(o[0]);
    for (const i of next) { steps[i] = step; found = true; }
  }
  return steps;
};

// Join groups that now run at the same speed.
const tidyRows = rows => rows.filter((w, i) => {
  const same = rows.slice(0, i).find(k => !k.s === !w.s && Math.abs(k.out - w.out) < 1e-6);
  if (same) same.n += w.n;
  return !same;
});
// Run every slow machine on a card at 100%.
const speedUp = card => {
  const r = RECIPE[card.recipe];
  card.rows.forEach(w => { if (isSlow(r, w)) w.out = fullOut(r, w); });
  card.rows = tidyRows(card.rows);
};
// Top a card up by an amount per minute, with full-speed machines only.
const fill = (card, amount, newId) => {
  const r = RECIPE[card.recipe], room = slowRoom(card);
  if (room > 1e-6) speedUp(card);
  const n = Math.ceil(amount / r.base - room - 1e-4);
  if (n > 0) card.rows = tidyRows([...card.rows, { id: newId(), n, out: r.base }]);
  return card;
};

// Everything on the board with the parts it takes and gives. Depth counts the steps from the resources.
const graph = (plan, s) => {
  const nodes = [
    ...s.autos.map(i => ({ key: 'auto-' + i, kind: 'auto', item: i, ins: [], outs: [i] })),
    ...plan.cards.map(c => c.item
      ? { key: c.id, kind: 'source', card: c, ins: [], outs: [c.item] }
      : { key: c.id, kind: 'card', card: c, ins: RECIPE[c.recipe].ins.map(i => i[0]), outs: RECIPE[c.recipe].outs.map(i => i[0]) }),
    ...s.ghosts.map(g => ({ key: 'ghost-' + g.recipe, kind: 'ghost', ghost: g, ins: RECIPE[g.recipe].ins.map(i => i[0]), outs: RECIPE[g.recipe].outs.map(i => i[0]) })),
    ...plan.goals.map(g => ({ key: g.id, kind: 'goal', goal: g, ins: [g.item], outs: [] }))
  ];
  const makers = {};
  nodes.forEach(n => n.outs.forEach(o => (makers[o] ||= []).push(n)));
  const depth = (n, path) => {
    if (n.depth !== undefined) return n.depth;
    if (path.has(n)) return 0;
    path.add(n);
    const d = Math.max(-1, ...n.ins.flatMap(i => (makers[i] || []).filter(m => !path.has(m)).map(m => depth(m, path)))) + 1;
    path.delete(n);
    return n.depth = d;
  };
  nodes.forEach(n => depth(n, new Set()));
  const links = nodes.flatMap(n => n.ins.flatMap(i => (makers[i] || []).filter(m => m !== n).map(m => ({ from: m, to: n, item: i }))));
  return { nodes: nodes.sort((a, b) => a.depth - b.depth), links };
};
