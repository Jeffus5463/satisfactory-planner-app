// The page: draws the plan, handles clicks and typing, and saves.
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fmt = n => { const v = Math.abs(n) < EPS ? 0 : n; return v.toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) >= 100 ? 1 : 2 }); };
const plain = n => String(round(n, 2));
const parse = t => { const v = parseFloat(String(t).replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(v) && v > 0 ? Math.min(v, 1e7) : 0; };
const uid = () => Math.random().toString(36).slice(2, 9);
const label = i => esc(ITEMS[i][0]);
const lower = i => ITEMS[i][0].toLowerCase();
const PATHS = {
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', x: 'M6 6l12 12M18 6L6 18', swap: 'M4 8h14l-4-4M20 16H6l4 4',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3', dots: 'M5 12h.01M12 12h.01M19 12h.01',
  find: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M16.5 16.5L21 21', flag: 'M6 21V4h12l-3 4 3 4H6', check: 'M5 13l4 4L19 7', folder: 'M3 7.5V18a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 21 18V9a1.5 1.5 0 0 0-1.5-1.5H12L10 5H4.5A1.5 1.5 0 0 0 3 6.5z', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
  bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8'
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[n]}"${n === 'dots' ? ' stroke-width="3.4"' : ''}/></svg>`;

const row = (n, out) => ({ id: uid(), n, out });
const example = () => ({
  name: 'Iron works', example: true,
  cards: [
    { id: uid(), item: 'OreIron', rows: [row(2, 60), row(4, 120)] },
    { id: uid(), recipe: 'IngotIron', rows: [row(4, 60), row(12, 30)] },
    { id: uid(), recipe: 'IronRod', rows: [row(4, 15)] }
  ],
  goals: [{ id: uid(), item: 'Rotor', rate: 4 }]
});
const blank = () => ({ name: 'New factory', cards: [], goals: [] });

let plan, sol, past = [], future = [], alts = true, typing = null, typedFrom = 0, flash = null;
const stacked = matchMedia('(max-width: 560px)');

// ---------- Drawing ----------
// Update the page in place, so a field being typed in or a slider being dragged is never replaced or moved.
let sliding = null;
const busy = el => el.contains(sliding || document.activeElement);
const morph = (a, b) => {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName || a.id !== b.id) { a.replaceWith(b); return; }
  if (a.nodeType === 3) { if (a.data !== b.data) a.data = b.data; return; }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (a.nodeName === 'INPUT') { if (a !== document.activeElement) a.value = b.getAttribute('value') || ''; return; }
  const ids = new Set([...b.children].map(c => c.id)), keep = new Map();
  for (const c of [...a.children]) if (c.id) { if (ids.has(c.id)) keep.set(c.id, c); else c.remove(); }
  let at = a.firstChild;
  for (const n of [...b.childNodes]) {
    const same = n.id && keep.get(n.id);
    if (same) {
      if (busy(same)) while (at !== same) { const next = at.nextSibling; a.append(at); at = next; }
      if (same !== at) a.insertBefore(same, at); else at = at.nextSibling;
      morph(same, n);
    }
    else if (at && !at.id && !n.id) { const next = at.nextSibling; morph(at, n); at = next; }
    else a.insertBefore(n, at);
  }
  while (at) { const next = at.nextSibling; at.remove(); at = next; }
};
const draw = (el, html) => { const t = el.cloneNode(false); t.innerHTML = html; morph(el, t); };

const GEYSERS = [['Impure geyser', 100], ['Normal geyser', 200], ['Pure geyser', 400]];
const mined = i => MINED.includes(i);
const presets = i => mined(i) ? [['Mk.1 on a normal node', 60], ['Mk.2 on a normal node', 120], ['Mk.3 on a normal node', 240]] : i === 'Water' ? [['Water extractor', 120]] : i === 'LiquidOil' ? [['Oil extractor on a normal node', 120]] : i === 'NitrogenGas' ? [['Resource well extractor on a normal node', 60]] : i === 'Power' ? GEYSERS : [];
const WELLS = { Water: 'Water Extractor', LiquidOil: 'Oil Extractor', NitrogenGas: 'Resource Well Extractor' };
const sourceName = i => i === 'Power' ? 'Geothermal Generator' : mined(i) ? 'Miner' : WELLS[i] ? 'Extractor' : 'Supply';
// Miners are shown by what they dig on a normal node at 100%: 60, 120 or 240 a minute.
const sourcePic = (i, rows = []) => { const top = Math.max(0, ...rows.map(w => digBase(i, w))); return machinePic(i === 'Power' ? sourceName(i) : mined(i) ? `Miner Mk.${top > 120 ? 3 : top > 60 || !top ? 2 : 1}` : WELLS[i], 54); };

// Parts are counted per minute, power in MW.
const unitOf = i => i === 'Power' ? '<small> MW</small>' : '<small>/min</small>';
const withUnit = (i, n) => fmt(n) + (i === 'Power' ? ' MW' : '');
const many = one => one.replace(/y$/, 'ie') + 's';
const plural = (n, one) => `${fmt(n)} ${esc((n === 1 ? one : many(one)).toLowerCase())}`;

// The clock of a group: a slider up to the 250% of the game, and what that gives.
const slideHtml = (w, full, item) => {
  const clock = w.out / full, at = Math.max(1, Math.min(250, Math.round(clock * 100))), top = full * MAX_CLOCK;
  return `<div class="slide${clock > MAX_CLOCK + 1e-6 ? ' over' : ''}"><input type="range" id="k-${w.id}" data-f="clock" data-row="${w.id}" min="1" max="250" step="1" value="${at}" style="--v:${round((at - 1) / 249)}" aria-label="Clock speed" aria-valuetext="${at}%, ${withUnit(item, w.out)} each"><button data-act="top" data-row="${w.id}" title="Set to 250%: ${withUnit(item, top)} each, ${withUnit(item, top * w.n)} in total">Max ${fmt(top)}</button></div>`;
};
// One line per group of machines: how many, and what each one makes.
const rowsHtml = (card, r) => {
  const one = r ? r.building : sourceName(card.item), what = esc(one.toLowerCase()), item = r ? r.item : card.item;
  return `<div class="rows">${card.rows.map(w => {
    const full = atFull(card, w), clock = full && w.out / full, over = clock > MAX_CLOCK + 1e-6, shards = shardsOf(clock), can = r && !w.s && SLOOP_SLOTS.includes(r.building), pct = Math.round(clock * 100);
    return `<div class="set" id="set-${w.id}"><div class="row"><div class="step"><button data-act="less" data-row="${w.id}" aria-label="${w.n <= 1 ? 'Remove this group' : `One ${what} fewer`}">${ic('minus')}</button><input id="n-${w.id}" data-f="n" data-row="${w.id}" inputmode="decimal" autocomplete="off" aria-label="How many ${many(what)}" value="${plain(w.n)}"><button data-act="more" data-row="${w.id}" aria-label="One ${what} more">${ic('plus')}</button></div><span class="by">×</span><label class="num"><input id="o-${w.id}" data-f="out" data-row="${w.id}" inputmode="decimal" autocomplete="off" aria-label="Output of each ${item === 'Power' ? 'in megawatts' : 'per minute'}" value="${plain(w.out)}">${unitOf(item)}</label>${full ? `<button class="clock${over ? ' over' : ''}" data-act="full" data-row="${w.id}" aria-label="Runs at ${pct}%. Set to 100%" title="Clock speed${shards ? `, takes ${plural(shards, 'power shard')} each` : ''}. Click for 100%">${pct}%</button>` : ''}</div>${
      full ? slideHtml(w, full, item) : ''}${
      over && can ? `<div class="note" id="w-${w.id}"><button data-act="sloop" data-row="${w.id}">Use Somersloops: ${fmt(full * MAX_CLOCK * 2)}</button></div>` : ''}${
      w.s ? `<button class="sl" id="s-${w.id}" data-act="sloop" data-row="${w.id}" title="Double output for 4 times the power" aria-label="Take the Somersloops out">Somersloops ×2${ic('x')}</button>` : ''}</div>`;
  }).join('')}<div class="more">${!r && presets(card.item).length
    ? presets(card.item).map(([n, v]) => `<button data-act="preset" data-card="${card.id}" data-v="${v}" title="Add a group: ${n}">${ic('plus')}${v}</button>`).join('')
    : `<button data-act="addrow" data-card="${card.id}" aria-label="Add a group" title="Add a group">${ic('plus')}</button>`}</div></div>`;
};

const needed = (id, amount) => plural(Math.ceil(amount / RECIPE[id].base - 1e-6), RECIPE[id].building);
const need = m => plural(m.n, RECIPE[m.recipe].building);
// What the button for a missing part does: speed up what is there, add whole machines, or both.
const fixText = m => m.n && m.speed ? `${ic('plus')}${need(m)}, all at 100%` : m.n ? `${ic('plus')}${need(m)}` : `${ic('bolt')}Run at 100%`;

// The bar fills with what is used. It says what is left, and how much of the output is in use.
const gauge = (state, share, text, side = '') => `<div class="gauge ${state}"><i style="width:${Math.max(0, Math.min(100, share * 100))}%"></i><span>${text}</span>${side ? `<em>${side}</em>` : ''}</div>`;
const percent = share => `${Math.min(99, Math.round(share * 100))}% used`;
const balanceHtml = item => {
  const used = sol.used[item] || 0, all = sol.made[item] || 0, left = all - used, goal = left - (sol.free[item] ?? left), free = left - goal;
  const share = all ? (used + goal) / all : used + goal ? 1 : 0;
  return left < -EPS ? gauge('bad', 1, `Short ${withUnit(item, -left)}`) : free < -EPS ? gauge('', 1, `Goal needs ${withUnit(item, -free)} more`) : free > EPS ? gauge('good', share, `${withUnit(item, free)} left`, percent(share)) : gauge('', share, all ? '100% used' : 'Nothing yet');
};

const flowHtml = (ins, outs = [], planned) => `<ul class="ins">${ins.map(([i, v]) => `<li data-in="${i}"${!planned && isShort(sol, i) ? ' class="bad"' : ''}>${picture(i, 28)}<span>${label(i)}</span><b>${fmt(v)}</b></li>`).join('')}${outs.map(([i, v]) => `<li class="extra" data-out="${i}" title="Also makes ${label(i)}">${picture(i, 28)}<span>${label(i)}</span><b>+${fmt(v)}</b></li>`).join('')}</ul>`;

const headHtml = (i, rate, sub, machine, tool = '') => `<div class="head">${picture(i, 60)}<div><h2>${label(i)}</h2><p>${sub}</p></div></div><div class="rate"><b>${fmt(rate)}</b>${unitOf(i)}<span class="by-machine">${machine}</span>${tool}</div>`;
// Nothing is crafted from power, so it has no button for the next step.
const nextBtn = i => i === 'Power' ? '' : `<button class="next" data-act="use" data-item="${i}" aria-label="Make something with ${label(i)}" title="Make something with ${label(i)}">${ic('plus')}</button>`;
const dots = (act, name, attrs) => `<button class="tool" data-act="${act}" ${attrs} aria-label="Options for ${name}" title="Options">${ic('dots')}</button>`;

// How many more miners or extractors a resource needs, at the output he set last.
const coverFor = (c, gap) => {
  if (sourceName(c.item) === 'Supply') return `${ic('plus')}${fmt(gap)}${unitOf(c.item)}`;
  return `${ic('plus')}${plural(Math.ceil(gap / (c.rows.at(-1)?.out || 60) - 1e-6), sourceName(c.item))}`;
};
const cardHtml = c => {
  if (c.item) {
    const gap = (sol.want[c.item] || 0) - (sol.made[c.item] || 0), n = c.rows.reduce((t, w) => t + w.n, 0);
    return `<section class="card" id="c-${c.id}">${headHtml(c.item, totalOf(c.rows), sourceName(c.item) === 'Supply' ? 'Brought in' : plural(n, sourceName(c.item)), sourcePic(c.item, c.rows), dots('options', label(c.item), `data-card="${c.id}"`))}${balanceHtml(c.item)}${rowsHtml(c)}${gap > EPS && c.item !== 'Power' ? `<button class="btn main" data-act="cover" data-card="${c.id}" data-v="${gap}">${coverFor(c, gap)}</button>` : ''}${nextBtn(c.item)}</section>`;
  }
  const r = RECIPE[c.recipe], x = sol.runs[c.id], first = plan.cards.find(k => k.recipe === c.recipe) === c, gap = first && sol.missing[c.recipe];
  return `<section class="card" id="c-${c.id}">${headHtml(r.item, x.outs[0][1], plural(x.machines, r.building) + (r.name !== ITEMS[r.item][0] && r.item !== 'Power' ? ` <span class="tag">${esc(r.name)}</span>` : ''), machinePic(r.building, 54), dots('options', label(r.item), `data-card="${c.id}"`))}${balanceHtml(r.item)}${rowsHtml(c, r)}${gap ? `<button class="btn main" data-act="build" data-recipe="${c.recipe}">${fixText(gap)}</button>` : ''}${flowHtml(x.ins, x.outs.slice(1))}${nextBtn(r.item)}</section>`;
};

const autoHtml = i => `<section class="card" id="auto-${i}">${headHtml(i, sol.want[i], 'Needed', sourcePic(i))}<button class="btn" data-act="mine" data-item="${i}">${ic('plus')}${sourceName(i) === 'Supply' ? 'Bring in' : `${sourceName(i)}s`}</button>${nextBtn(i)}</section>`;

const other = i => i === 'Power' ? 'Pick another fuel' : 'Pick another recipe';
// A missing step, shown as it will be once built.
const ghostHtml = g => {
  const r = RECIPE[g.recipe], ways = ALL.filter(q => q.outs.some(o => o[0] === g.item)).length, per = makes(r, g.item), all = g.n * per;
  return `<section class="card ghost" id="ghost-${g.recipe}">${headHtml(g.item, all, 'Missing', machinePic(r.building, 54))}${g.spare > EPS ? gauge('', (all - g.spare) / all, `${withUnit(g.item, g.spare)} left`, percent((all - g.spare) / all)) : ''}<div class="two"><button class="btn main" data-act="build" data-recipe="${g.recipe}">${fixText(g)}</button>${ways > 1 ? `<button class="btn" data-act="ways" data-item="${g.item}" data-recipe="${g.recipe}" data-v="${g.need}" aria-label="${other(g.item)}" title="${other(g.item)}">${ic('swap')}</button>` : ''}</div>${flowHtml(r.ins.map(([i, v]) => [i, v * g.n]), [], true)}</section>`;
};

const goalGot = g => Math.max(0, Math.min((sol.made[g.item] || 0) - (sol.used[g.item] || 0), g.rate));
const goalState = g => {
  const got = goalGot(g), short = [...shortBehind(plan, sol, g.item)];
  return { got, short, done: got >= g.rate - EPS && !short.length };
};
// What one machine at 100% adds to a goal.
const goalStep = g => { const c = plan.cards.find(k => k.recipe && makes(RECIPE[k.recipe], g.item)), r = c ? RECIPE[c.recipe] : DEFAULT[g.item]; return [makes(r, g.item), r.building.toLowerCase()]; };
const goalHtml = g => {
  const { got, short, done } = goalState(g), full = got >= g.rate - EPS, [, one] = goalStep(g);
  return `<section class="card goal${done ? ' done' : ''}" id="g-${g.id}"><button class="tool" data-act="delgoal" data-goal="${g.id}" aria-label="Remove the ${label(g.item)} goal" title="Remove goal">${ic('x')}</button><span class="shown" data-in="${g.item}">${picture(g.item, 76)}</span><h2>${label(g.item)}</h2>${g.item === 'Power' ? '<p>On top of its own use</p>' : ''}<div class="step"><button data-act="goalless" data-goal="${g.id}" aria-label="One ${esc(one)} less" title="One ${esc(one)} less">${ic('minus')}</button><label><input id="rate-${g.id}" data-f="rate" data-goal="${g.id}" inputmode="decimal" autocomplete="off" aria-label="${label(g.item)} wanted ${g.item === 'Power' ? 'in megawatts' : 'per minute'}" value="${plain(g.rate)}">${unitOf(g.item)}</label><button data-act="goalmore" data-goal="${g.id}" aria-label="One ${esc(one)} more" title="One ${esc(one)} more">${ic('plus')}</button></div>${
    done ? gauge('good', 1, `${ic('check')}Goal met`) : full ? gauge('bad', 1, short.length > 1 ? `Short of ${short.length} parts` : `Short of ${label(short[0])}`) : gauge('', g.rate ? got / g.rate : 0, `${fmt(got)} of ${fmt(g.rate)}`)}</section>`;
};
// What stands between the board and the goals, in building order.
const missingList = () => net.nodes.filter(n => sol.missing[n.ghost?.recipe || n.card?.recipe]).map(n => sol.missing[n.ghost?.recipe || n.card.recipe]).filter((m, i, all) => all.indexOf(m) === i);

const STARTERS = ['OreIron', 'OreCopper', 'Stone', 'Coal', 'OreGold', 'RawQuartz', 'LiquidOil', 'Water'].filter(i => ITEMS[i]);
const emptyHtml = () => `<div class="empty"><h2>Start with a resource</h2><div class="tiles">${STARTERS.map(i => `<button data-act="mine" data-item="${i}">${picture(i, 72)}${label(i)}</button>`).join('')}</div><button class="lnk" data-act="example">Load the example</button></div>`;

// Power used, out of the power made once the project has its own.
const powerHtml = () => {
  const used = Math.ceil(sol.mw - EPS), made = Math.floor((sol.made.Power || 0) + EPS);
  return !sol.powered || !(used + made) ? `<b>${fmt(used)}</b> MW` : sol.mw > made + EPS ? `<b>Short ${fmt(used - made)}</b> MW` : `<b>${fmt(used)}</b> of ${fmt(made)} MW`;
};

let net = { nodes: [], links: [] }, bare = true;
const render = () => {
  sol = solve(plan);
  net = graph(plan, sol);
  bare = !plan.cards.length && !plan.goals.length;
  if (document.activeElement !== $('#name')) $('#name').value = plan.name;
  $('#undo').disabled = !past.length; $('#redo').disabled = !future.length; $('#wipe').disabled = bare;
  const sum = bare ? '' : `<button data-act="buildings" title="What to build"><b>${fmt(sol.machines)}</b> machine${sol.machines === 1 ? '' : 's'}</button><span title="Power used, with miners and extractors">${powerHtml()}</span>${plan.goals.map(g => { const st = goalState(g); return `<button class="chip" data-act="see" data-goal="${g.id}" aria-label="Go to the ${label(g.item)} goal" title="${label(g.item)}">${picture(g.item, 30)}<b>${st.done ? ic('check') : st.got >= g.rate - EPS ? 'Short' : `${fmt(st.got)} of ${fmt(g.rate)}`}</b></button>`; }).join('')}`;
  draw($('#sum'), sum);
  draw($('#sum2'), sum);
  const todo = missingList();
  draw($('#todo'), todo.length ? `<button data-act="missing"><b>${todo.length}</b> missing</button><button class="btn main" data-act="all">${ic('plus')}Add all</button>` : '');
  draw($('#flow'), bare ? emptyHtml() : `<svg id="wires" aria-hidden="true"></svg>${net.nodes.map(n => n.kind === 'auto' ? autoHtml(n.item) : n.kind === 'ghost' ? ghostHtml(n.ghost) : n.kind === 'goal' ? goalHtml(n.goal) : cardHtml(n.card)).join('')}`);
  setOut();
};

// ---------- Changing the plan ----------
const copy = p => JSON.parse(JSON.stringify(p));
const remember = () => { past.push(copy(plan)); if (past.length > 100) past.shift(); future = []; };
const change = fn => { remember(); typing = null; fn(); delete plan.example; render(); save(); };
const findRow = id => { for (const c of plan.cards) for (const w of c.rows) if (w.id === id) return [w, c]; return []; };
const setClock = (card, w, clock) => {
  const full = atFull(card, w);
  if (card.item) w.base = full;
  w.out = round(full * clock, 6);
};
// Typing the 100% output of another miner or node means that one. Anything else is a clock speed of the one that was there.
const setOutput = (card, w, out) => {
  w.out = out;
  const all = card.item && speedsOf(card.item);
  if (!all) return;
  if (all.includes(out)) w.base = out;
  else if (out <= typedFrom * MAX_CLOCK) w.base = typedFrom;
  else delete w.base;
};
// A box that takes over from another one keeps its place on the board.
const takeOver = (was, now) => {
  const a = was.replace(/^[cg]-/, ''), b = now.replace(/^[cg]-/, '');
  if (spots[was]) spots[now] = spots[was];
  if (plan.at?.[a]) { plan.at[b] = plan.at[a]; delete plan.at[a]; }
  if (hold === was) hold = now;
};
const cardFor = (id, was = id) => {
  let c = plan.cards.find(k => k.recipe === id);
  if (!c) { plan.cards.push(c = { id: uid(), recipe: id, rows: [] }); takeOver('ghost-' + was, 'c-' + c.id); }
  flash = 'c-' + c.id;
  return c;
};
const addMachines = (id, amount, was) => fill(cardFor(id, was), amount, uid);
// Enough generators for the power that is short, counting what they need themselves, otherwise one.
const addPower = (id, was) => {
  const c = cardFor(id, was), short = solve({ ...plan, cards: [c, ...plan.cards.filter(k => k !== c)] }).missing[id];
  fill(c, short?.amount || RECIPE[id].base, uid);
};
// Adding machines by hand: enough for the goal if one needs them, otherwise one machine.
const addRecipe = id => change(() => RECIPE[id].item === 'Power' ? addPower(id) : addMachines(id, sol.missing[id]?.amount || RECIPE[id].base));
const addSource = i => change(() => {
  const amount = i === 'Power' ? 0 : sol.want[i] || 0, each = presets(i)[1]?.[1] || presets(i)[0]?.[1] || 60;
  const c = { id: uid(), item: i, rows: [row(Math.max(1, Math.ceil(amount / each - 1e-6)), each)] };
  plan.cards.unshift(c);
  takeOver('auto-' + i, 'c-' + c.id);
  flash = 'c-' + c.id;
});

const ACT = {
  more: d => change(() => { findRow(d.row)[0].n++; }),
  less: d => {
    const [w, c] = findRow(d.row);
    if (w.n > 1) { change(() => { w.n--; }); return; }
    change(() => { c.rows = c.rows.filter(k => k !== w); });
    toast('Removed the group', true);
  },
  sloop: d => change(() => { const w = findRow(d.row)[0]; w.s = w.s ? 0 : 1; }),
  addrow: d => {
    const c = plan.cards.find(k => k.id === d.card), w = row(1, c.recipe ? RECIPE[c.recipe].base : c.rows.at(-1)?.out || 60);
    change(() => c.rows.push(w));
    const el = $('#n-' + w.id); el.focus(); el.select();
  },
  preset: d => change(() => plan.cards.find(k => k.id === d.card).rows.push(row(1, +d.v))),
  cover: d => change(() => {
    const c = plan.cards.find(k => k.id === d.card), w = c.rows.at(-1);
    if (!w) c.rows.push(row(Math.ceil(+d.v / 60 - 1e-6), 60));
    else if (sourceName(c.item) === 'Supply') w.out = Math.ceil((w.out + +d.v / w.n) * 100 - 1e-6) / 100;
    else { w.out ||= 60; w.n += Math.ceil(+d.v / w.out - 1e-6); }
  }),
  full: d => change(() => { const [w, c] = findRow(d.row); setClock(c, w, 1); if (c.recipe) c.rows = tidyRows(c.rows); }),
  top: d => change(() => { const [w, c] = findRow(d.row); setClock(c, w, MAX_CLOCK); }),
  speed: d => change(() => speedUp(plan.cards.find(k => k.id === d.card))),
  goalmore: d => change(() => { const g = plan.goals.find(k => k.id === d.goal), [step] = goalStep(g); g.rate = round((Math.floor(g.rate / step + 1e-6) + 1) * step); }),
  goalless: d => change(() => { const g = plan.goals.find(k => k.id === d.goal), [step] = goalStep(g); g.rate = round(Math.max(1, Math.ceil(g.rate / step - 1e-6) - 1) * step); }),
  spare: d => change(() => { const c = plan.cards.find(k => k.id === d.card), r = RECIPE[c.recipe]; const n = Math.floor(enoughFor(sol, r) + 1e-6); c.rows = tidyRows([...c.rows, row(n, r.base)]); }),
  del: d => {
    const c = plan.cards.find(k => k.id === d.card);
    change(() => { plan.cards = plan.cards.filter(k => k !== c); });
    toast(`Removed ${ITEMS[c.item || RECIPE[c.recipe].item][0]}`, true);
  },
  delgoal: d => {
    const g = plan.goals.find(k => k.id === d.goal);
    change(() => { plan.goals = plan.goals.filter(k => k !== g); });
    toast(`Removed the ${ITEMS[g.item][0]} goal`, true);
  },
  build: d => change(() => addMachines(d.recipe, sol.missing[d.recipe].amount)),
  all: () => change(() => { Object.values(sol.missing).forEach(m => addMachines(m.recipe, m.amount)); flash = null; }),
  missing: (d, el) => openMenu(missingList().map(m => `<button data-act="build" data-recipe="${m.recipe}">${picture(m.item, 34)}<span>${label(m.item)}</span><b>${m.n ? need(m) : 'Run at 100%'}</b>${machinePic(RECIPE[m.recipe].building, 36)}</button>`).join(''), el),
  mine: d => addSource(d.item),
  use: (d, el) => openPicker({ kind: 'use', item: d.item }, el),
  ways: (d, el) => openPicker({ kind: 'ways', item: d.item, amount: +d.v, was: d.recipe }, el),
  swap: (d, el) => openPicker({ kind: 'swap', card: d.card, item: RECIPE[plan.cards.find(k => k.id === d.card).recipe].item }, el),
  add: (d, el) => openPicker({ kind: 'use' }, el),
  bring: (d, el) => openPicker({ kind: 'bring' }, el),
  power: (d, el) => openPicker({ kind: 'power' }, el),
  goal: (d, el) => openPicker({ kind: 'goal' }, el),
  undo: () => { if (past.length) { future.push(copy(plan)); plan = past.pop(); typing = null; render(); save(); } },
  redo: () => { if (future.length) { past.push(copy(plan)); plan = future.pop(); typing = null; render(); save(); } },
  see: d => { flash = 'g-' + d.goal; render(); },
  zoomin: () => zoomTo(1.25), zoomout: () => zoomTo(.8), fit: () => fit(true),
  tidy: () => { change(() => { delete plan.at; }); fit(true); toast('Tidied up', true); },
  menu: (d, el) => openMenu(`${stacked.matches && !bare ? `<button class="bad" data-act="wipe">${ic('bin')}Clear all</button>` : ''}<button data-act="example">${ic('box')}Add the example</button><p>Drag the board to move around. Scroll to zoom. Drag a box to move it.</p><p>Recipes from game version 1.0. Icons are Satisfactory art by Coffee Stain Studios, from the Satisfactory wikis.</p>`, el),
  buildings: (d, el) => openMenu(`<h2>What to build</h2>${Object.entries(sol.buildings).filter(b => b[1]).sort((a, b) => b[1] - a[1]).map(([b, n]) => `<div>${machinePic(b, 48)}<span>${esc(b)}</span><b>${fmt(n)}</b></div>`).join('') || '<p>No machines yet.</p>'}${sol.shards ? `<div>${picture('CrystalShard', 48)}<span>Power Shard</span><b>${fmt(sol.shards)}</b></div>` : ''}`, el),
  options: (d, el) => {
    const c = plan.cards.find(k => k.id === d.card), r = RECIPE[c.recipe], n = r ? Math.floor(enoughFor(sol, r) + 1e-6) : 0;
    openMenu(`${r && c.rows.some(w => isSlow(r, w)) ? `<button data-act="speed" data-card="${c.id}">${ic('bolt')}Run all at 100%</button>` : ''}${r ? `<button data-act="swap" data-card="${c.id}">${ic('swap')}Change ${r.item === 'Power' ? 'fuel' : 'recipe'}</button>` : ''}${n >= 1 && isFinite(n) ? `<button data-act="spare" data-card="${c.id}">${ic('plus')}Use what’s left: ${needed(r.id, n * r.base)}</button>` : ''}<button class="bad" data-act="del" data-card="${c.id}">${ic('bin')}Remove</button>`, el);
  },
  example: () => { addProject(example()); toast('Added the example as a project'); },
  wipe: () => { $('#sure-title').textContent = `Clear ${plan.name.trim() || 'this project'}?`; $('#sure').showModal(); },
  clear: () => { $('#sure').close(); change(() => { plan = { ...blank(), name: plan.name }; }); toast('Cleared', true); },
  projects: () => { listProjects(); $('#projects').showModal(); },
  open: d => { $('#projects').close(); openProject(d.id); },
  fresh: () => {
    $('#projects').close();
    addProject(blank());
    if (matchMedia('(pointer: fine)').matches) { $('#name').focus(); $('#name').select(); }
  },
  pmenu: (d, el) => openMenu(`<button data-act="twin" data-id="${d.id}">${ic('copy')}Duplicate</button><button class="bad" data-act="drop" data-id="${d.id}">${ic('bin')}Delete</button>`, el),
  twin: d => { const p = copy(shelf.list[d.id].plan); p.name = `${p.name} copy`.slice(0, 80); addProject(p); $('#projects').close(); },
  drop: d => dropProject(d.id),
  close: (d, el) => el.closest('dialog').close()
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'), box = e.target.closest('.card');
  // The box being worked on stays where it is on the screen when the others move.
  if (box) hold = box.id; else if (!e.target.closest('dialog')) hold = null;
  if (b) {
    // A menu item acts from where its menu was opened.
    const from = b.closest('#menu') ? menuFrom : b;
    if (from !== b) $('#menu').close();
    ACT[b.dataset.act](b.dataset, from);
  }
  else if (e.target.nodeName === 'DIALOG') e.target.close();
});
document.addEventListener('input', e => {
  const t = e.target, f = t.dataset.f;
  if (!f) return;
  if (typing !== t.id) {
    remember(); typing = t.id;
    if (f === 'out') { const [w, c] = findRow(t.dataset.row); typedFrom = atFull(c, w); }
  }
  if (f === 'name') plan.name = t.value.slice(0, 80);
  else if (f === 'rate') plan.goals.find(g => g.id === t.dataset.goal).rate = parse(t.value);
  else {
    const [w, c] = findRow(t.dataset.row);
    if (f === 'clock') {
      // By hand the slider catches on every 50%, where the next power shard starts.
      const step = Math.round(t.value / 50) * 50;
      if (byHand && step && Math.abs(t.value - step) <= (step === 100 || step === 250 ? 4 : 2)) t.value = step;
      setClock(c, w, t.value / 100);
    } else if (f === 'out') setOutput(c, w, parse(t.value));
    else w.n = parse(t.value);
  }
  delete plan.example;
  hold = t.closest('.card')?.id || null;
  render(); save();
});
let byHand = false;
document.addEventListener('pointerdown', e => { if (e.target.type === 'range') { sliding = e.target; byHand = true; } }, true);
for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => { sliding = null; });
// Each drag of a slider is one step to undo.
document.addEventListener('change', e => { if (e.target.type === 'range' && byHand) typing = null; });
// If the picture sheet will not load, use the drawn pictures instead.
const sheet = new Image();
sheet.onerror = () => { PHOTOS = []; render(); if ($('#pick').open) list(); };
sheet.src = 'icons.webp';
const sheet2 = new Image();
sheet2.onerror = () => { MACHINES = []; render(); };
sheet2.src = 'machines.webp';
document.addEventListener('focusin', e => { if (e.target.matches('.num input, .step input')) e.target.select(); });
document.addEventListener('focusout', e => { if (e.target.dataset?.f) { typing = null; setTimeout(render); } });
document.addEventListener('keydown', e => {
  const t = e.target, f = t.dataset?.f;
  byHand = false;
  if ((e.ctrlKey || e.metaKey) && !e.altKey && /^[zy]$/i.test(e.key) && t.id !== 'q') { e.preventDefault(); t.blur?.(); ACT[/y/i.test(e.key) || e.shiftKey ? 'redo' : 'undo'](); }
  else if (f && e.key === 'Enter') t.blur();
  else if (f && f !== 'name' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault();
    t.value = plain(Math.max(0, parse(t.value) + (e.key === 'ArrowUp' ? 1 : -1)));
    t.dispatchEvent(new Event('input', { bubbles: true }));
  }
});

// ---------- The picture picker ----------
let pick = null;
const place = (dlg, el) => {
  const b = el.getBoundingClientRect(), w = dlg.offsetWidth, h = dlg.offsetHeight;
  dlg.style.left = Math.max(12, Math.min(b.left, innerWidth - w - 12)) + 'px';
  dlg.style.top = Math.max(12, Math.min(b.bottom + 6, innerHeight - h - 12)) + 'px';
};
let menuFrom = null;
const openMenu = (html, el) => {
  menuFrom = el;
  $('#menu').innerHTML = html;
  $('#menu').showModal();
  place($('#menu'), el);
};
const openPicker = (what, el) => {
  pick = what;
  const { kind, item } = what, name = item && ITEMS[item][0];
  const title = { use: item ? `Make with ${lower(item)}` : 'Add machines', ways: name, swap: name, goal: 'Set a goal', bring: 'Add a resource', power: 'Add power' }[kind];
  draw($('#ptitle'), `${item ? picture(item, 44) : ''}<div><h2>${esc(title)}</h2></div><button class="tool" data-act="close" aria-label="Close">${ic('x')}</button>`);
  $('#altbox').hidden = kind === 'bring' || kind === 'power' || item === 'Power';
  $('#alts').checked = alts;
  $('#q').value = '';
  $('#q').placeholder = 'Search';
  list();
  $('#pick').showModal();
  $('#list').scrollTop = 0;
  place($('#pick'), el);
  if (matchMedia('(pointer: fine)').matches) $('#q').focus(); else $('#ptitle button').focus();
};
// Water can be pumped anywhere, so a generator never waits for it.
const lacks = (r, have) => r.ins.filter(([i]) => !have.has(i) && !(r.item === 'Power' && i === 'Water'));
// With a fuel given, a generator is listed under its fuel.
const recipeOpt = (r, have, fuel) => {
  const on = plan.cards.some(c => c.recipe === r.id), lack = fuel ? [] : lacks(r, have);
  return `<button class="opt" data-recipe="${r.id}"><span class="shot">${picture(fuel || r.item, 56)}</span><span class="what"><strong>${fuel ? label(fuel) : esc(r.name)}</strong>${lack.length ? `<em class="bad">Needs ${lack.map(i => label(i[0])).join(', ')}</em>` : ''}<span class="mk">${r.ins.map(([i, v]) => `<span title="${label(i)}">${picture(i, 26)}<span class="sr">${label(i)}</span>${fmt(v)}</span>`).join('')}</span></span><span class="end"><b>${fmt(r.base)}${unitOf(r.item)}</b>${sol.missing[r.id] ? '<span class="tag goalt">For goal</span>' : on ? '<span class="tag plain">Added</span>' : r.alt ? '<span class="tag">Alternate</span>' : ''}</span><span class="maker">${machinePic(r.building, 48)}<em>${esc(r.building)}</em></span></button>`;
};
const itemOpt = (i, note) => `<button class="opt" data-pick="${i}"><span class="shot">${picture(i, 56)}</span><span class="what"><strong>${label(i)}</strong></span>${note ? `<span class="end"><em>${esc(note)}</em></span>` : ''}</button>`;
const POWER = ALL.filter(r => r.item === 'Power');
const powerList = hit => POWER.filter(hit).map(r => recipeOpt(r, new Set(), r.ins[0][0])).join('');
const geyserOpt = () => `<button class="opt" data-pick="Power"><span class="shot">${picture('Power', 56)}</span><span class="what"><strong>Geyser</strong><span class="mk">${GEYSERS.map(g => g[1]).join(', ').replace(/, (?=\d+$)/, ' or ')} MW</span></span><span class="maker">${machinePic('Geothermal Generator', 48)}<em>Geothermal Generator</em></span></button>`;
const group = (title, html) => html ? `${title ? `<h3>${title}</h3>` : ''}${html}` : '';
const list = () => {
  const q = $('#q').value.trim().toLowerCase(), have = haveSet(plan, sol), { kind, item } = pick;
  const hitItem = i => (i === 'Power' ? 'power energy electricity generator' : lower(i)).includes(q), hit = r => `${r.name} ${r.building}`.toLowerCase().includes(q) || hitItem(r.item);
  const byName = (a, b) => ITEMS[a][0].localeCompare(ITEMS[b][0]);
  let html = '';
  if (kind === 'use') {
    const order = (a, b) => !!sol.missing[b.id] - !!sol.missing[a.id] || a.alt - b.alt || a.name.localeCompare(b.name);
    const pool = ALL.filter(r => r.ins.length && (alts || !r.alt) && (!item || r.ins.some(i => i[0] === item)) && hit(r)).sort(order);
    const now = pool.filter(r => !lacks(r, have).length), near = pool.filter(r => lacks(r, have).length === 1 && (item || r.ins.length > 1));
    html = group(near.length && (pick.more || (q && !now.length)) ? 'Ready to make' : '', now.map(r => recipeOpt(r, have)).join('')) || `<p>${have.size ? 'Nothing yet from what’s on the board.' : 'Add a resource first.'}</p>`;
    if (near.length) html += pick.more || (q && !now.length) ? group('Needs one more part', near.slice(0, 60).map(r => recipeOpt(r, have)).join('')) : `<button class="btn" id="more">${near.length} more need another part</button>`;
  } else if (kind === 'power') {
    html = powerList(hit) + ('geyser geothermal generator'.includes(q) || hitItem('Power') ? geyserOpt() : '') || '<p>No generator matches.</p>';
  } else if (item === 'Power') {
    html = powerList(r => hit(r)) || '<p>No fuel matches.</p>';
  } else if (kind === 'ways' || kind === 'swap') {
    const now = plan.cards.find(c => c.id === pick.card)?.recipe;
    const ways = ALL.filter(r => (kind === 'swap' ? r.item === item : r.outs.some(o => o[0] === item)) && (alts || !r.alt || r.id === now) && hit(r)).sort((a, b) => (b.id === now) - (a.id === now) || (b === DEFAULT[item]) - (a === DEFAULT[item]) || a.alt - b.alt || a.name.localeCompare(b.name));
    html = ways.map(r => recipeOpt(r, have)).join('') || '<p>No recipe matches.</p>';
  } else if (kind === 'goal') {
    const steps = reachable(have, alts), all = Object.keys(ITEMS).filter(i => !isRaw[i] && i !== 'Power' && hitItem(i));
    const can = all.filter(i => steps[i] > 0).sort((a, b) => steps[b] - steps[a] || byName(a, b)), rest = all.filter(i => steps[i] === undefined).sort(byName);
    html = (hitItem('Power') ? itemOpt('Power') : '') + group('From what you have', can.map(i => itemOpt(i, steps[i] === 1 ? '1 step' : `${steps[i]} steps`)).join('')) + group(can.length ? 'Needs more resources' : '', rest.map(i => itemOpt(i)).join('')) || '<p>No part matches.</p>';
  } else {
    const all = Object.keys(ITEMS).filter(i => i !== 'Power' && hitItem(i)).sort(byName);
    html = group('Resources', all.filter(i => isRaw[i]).map(i => itemOpt(i)).join('')) + group('Parts made elsewhere', all.filter(i => !isRaw[i]).map(i => itemOpt(i)).join('')) || '<p>No part matches.</p>';
  }
  $('#list').innerHTML = html;
};
const choose = b => {
  const { kind } = pick, d = b.dataset;
  $('#pick').close();
  if (d.recipe && (kind === 'use' || kind === 'power')) addRecipe(d.recipe);
  else if (kind === 'ways' && pick.item === 'Power') change(() => addPower(d.recipe, pick.was));
  else if (kind === 'ways') change(() => {
    const r = RECIPE[d.recipe], per = r.outs.find(o => o[0] === pick.item)[1];
    addMachines(r.id, pick.amount / per * r.base, pick.was);
  });
  else if (kind === 'swap') change(() => { const c = plan.cards.find(k => k.id === pick.card), total = totalOf(c.rows), was = RECIPE[c.recipe]; c.recipe = d.recipe; if (pick.item === 'Power' && was.building !== RECIPE[d.recipe].building) c.rows = [row(Math.max(1, Math.ceil(total / RECIPE[d.recipe].base - 1e-6)), RECIPE[d.recipe].base)]; flash = 'c-' + c.id; });
  else if (kind === 'goal') change(() => {
    let g = plan.goals.find(k => k.item === d.pick);
    if (!g) plan.goals.push(g = { id: uid(), item: d.pick, rate: DEFAULT[d.pick].outs.find(o => o[0] === d.pick)[1] });
    flash = 'g-' + g.id;
  });
  else { const c = plan.cards.find(k => k.item === d.pick); if (c) { flash = 'c-' + c.id; render(); } else addSource(d.pick); }
};
$('#list').addEventListener('click', e => {
  if (e.target.closest('#more')) { pick.more = true; list(); return; }
  const b = e.target.closest('.opt'); if (b) choose(b);
});
$('#q').addEventListener('input', () => { list(); $('#list').scrollTop = 0; });
$('#find').addEventListener('submit', e => { e.preventDefault(); const b = $('#list .opt'); if (b) choose(b); });
$('#alts').addEventListener('change', e => { alts = e.target.checked; try { localStorage.setItem('planner-alts', alts ? '1' : '0'); } catch {} list(); });

let timer, takeBack = null;
const toast = (text, undo) => {
  const t = $('#toast');
  takeBack = typeof undo === 'function' ? undo : ACT.undo;
  // An open list covers the page, so the message goes inside it to stay in reach.
  ($('#projects').open ? $('#projects') : document.body).append(t);
  t.firstElementChild.textContent = text; t.lastElementChild.hidden = !undo; t.hidden = false;
  const hide = () => { clearTimeout(timer); timer = setTimeout(() => t.matches(':hover, :focus-within') || document.hidden ? hide() : t.hidden = true, 5000); };
  hide();
};
$('#projects').addEventListener('close', () => document.body.append($('#toast')));
$('#toast button').addEventListener('click', () => { $('#toast').hidden = true; takeBack?.(); });

