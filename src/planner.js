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

const clockOf = (r, row) => row.out / (r.base * (row.s ? 2 : 1));
const totalOf = rows => rows.reduce((t, w) => t + w.n * w.out, 0);

// Everything one card makes, uses and draws.
const run = card => {
  if (card.item) return { ins: [], outs: [[card.item, totalOf(card.rows)]], machines: 0, mw: 0 };
  const r = RECIPE[card.recipe];
  const made = totalOf(card.rows) / r.base;
  const fed = card.rows.reduce((t, w) => t + w.n * clockOf(r, w), 0);
  return {
    ins: r.ins.map(([i, v]) => [i, v * fed]),
    outs: r.outs.map(([i, v]) => [i, v * made]),
    machines: card.rows.reduce((t, w) => t + w.n, 0),
    mw: card.rows.reduce((t, w) => t + w.n * r.mw * clockOf(r, w) ** 1.321928 * (w.s ? 4 : 1), 0)
  };
};

// Machines are always topped up at full speed: slow ones go to 100% first, then whole machines are added.
const fullOut = (r, w) => r.base * (w.s ? 2 : 1);
const isSlow = (r, w) => w.out < fullOut(r, w) - EPS;
// What a card would gain with every machine at 100%, counted in machines.
const slowRoom = card => {
  const r = RECIPE[card.recipe];
  return card.rows.reduce((t, w) => t + (isSlow(r, w) ? w.n * (fullOut(r, w) - w.out) : 0), 0) / r.base;
};
const makes = (r, item) => r.outs.find(o => o[0] === item)?.[1] || 0;

// Balance the board, then walk back from the goals to find what is still missing.
const solve = plan => {
  const made = {}, used = {}, runs = {}, sourced = new Set();
  let machines = 0, mw = 0;
  const buildings = {};
  for (const card of plan.cards) {
    const x = runs[card.id] = run(card);
    x.ins.forEach(([i, v]) => add(used, i, v));
    x.outs.forEach(([i, v]) => add(made, i, v));
    machines += x.machines; mw += x.mw;
    if (card.item) sourced.add(card.item); else add(buildings, RECIPE[card.recipe].building, x.machines);
  }
  const want = { ...used }, have = { ...made }, missing = {};
  plan.goals.forEach(g => add(want, g.item, g.rate));
  const queue = Object.keys(want);
  for (let i = 0; queue.length && i < 20000; i++) {
    const item = queue.shift(), gap = (want[item] || 0) - (have[item] || 0);
    if (gap < EPS || isRaw[item]) continue;
    const card = plan.cards.find(c => c.recipe && RECIPE[c.recipe].item === item);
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
  return { made, used, want, left, free, runs, machines, mw, buildings, autos, missing, ghosts, sourced };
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
