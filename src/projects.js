// Projects: one plan per factory, kept on this device and, when the page can, in its database.
// shelf.list holds { plan, stamp, edited, dirty } by id. stamp is the last version known to be in the database.
let shelf = { open: '', list: {} }, starter = null, base = null, saving, timerId = '', cut = false;
const steps = {}, chain = {};
const say = t => { $('#saved').textContent = t; $('#saved').className = t === 'Saved' || t === 'Saving' || t === 'Saved on this device' ? 'sr' : ''; };
const keepLocal = () => { try { localStorage.setItem('planner-projects', JSON.stringify(shelf)); return true; } catch { return false; } };
const valid = p => p && Array.isArray(p.cards) && Array.isArray(p.goals)
  && p.cards.every(c => Array.isArray(c.rows) && (c.recipe ? RECIPE[c.recipe] : ITEMS[c.item])) && p.goals.every(g => ITEMS[g.item]);

// One write at a time for each project.
const queue = (id, job) => chain[id] = (chain[id] || Promise.resolve()).then(job);
const push = id => base && queue(id, async () => {
  const it = shelf.list[id];
  if (!it?.dirty) return;
  const text = JSON.stringify(it.plan), stamp = Math.max(Date.now(), it.stamp + 1);
  try {
    await base.doc(id).set({ plan: text, stamp });
    it.stamp = stamp;
    if (JSON.stringify(it.plan) === text) { it.dirty = false; say('Saved'); }
    keepLocal();
  } catch { say('Saved on this device only'); }
});
const save = () => {
  const id = shelf.open, it = shelf.list[id] ||= { stamp: 0 };
  if (starter === id) starter = null;
  Object.assign(it, { plan, edited: Date.now(), dirty: true });
  const ok = keepLocal();
  if (base) say('Saving'); else say(ok ? cut ? 'Saved on this device only' : 'Saved on this device' : 'Not saved');
  if (timerId && timerId !== id) push(timerId);
  timerId = id;
  clearTimeout(saving); saving = setTimeout(() => push(id), 700);
};

const openProject = id => {
  if (shelf.open) steps[shelf.open] = { past, future };
  shelf.open = id; plan = shelf.list[id].plan;
  ({ past, future } = steps[id] || { past: [], future: [] });
  typing = null; flash = null; hold = null; spots = {}; fresh = true;
  if ($('#board').contains(document.activeElement) || document.activeElement === $('#name')) document.activeElement.blur();
  $('#toast').hidden = true;
  keepLocal(); render();
};
const addProject = p => {
  const id = uid(), names = Object.values(shelf.list).map(i => i.plan.name), first = p.name;
  for (let k = 2; names.includes(p.name); k++) p.name = `${first} ${k}`;
  delete p.example;
  if (starter) { delete shelf.list[starter]; starter = null; }
  shelf.list[id] = { plan: p, stamp: 0 };
  openProject(id); save();
};
const byDate = () => Object.entries(shelf.list).sort((a, b) => (b[1].edited || b[1].stamp) - (a[1].edited || a[1].stamp));
const dropProject = id => {
  const it = shelf.list[id], was = shelf.open === id;
  delete shelf.list[id];
  if (base && it.stamp) queue(id, () => base.doc(id).delete().catch(() => say('Could not delete it online')));
  if (!Object.keys(shelf.list).length) { const k = uid(); shelf.list[k] = { plan: blank(), stamp: 0 }; starter = k; }
  if (was) openProject(byDate()[0][0]); else keepLocal();
  listProjects();
  toast(`Deleted ${it.plan.name || 'the project'}`, () => {
    $('#projects').close();
    if (starter) { delete shelf.list[starter]; starter = null; }
    shelf.list[id] = { ...it, dirty: true };
    openProject(id); push(id);
  });
};
const listProjects = () => {
  $('#shelf').innerHTML = byDate().map(([id, { plan: p }]) => {
    const s = solve(p), ends = p.goals.length ? p.goals.map(g => g.item) : p.cards.filter(c => c.recipe).map(c => RECIPE[c.recipe].item).filter(i => !s.used[i]);
    const pics = [...new Set(ends.length ? ends : p.cards.map(c => c.item).filter(Boolean))].slice(0, 3);
    return `<div class="proj${id === shelf.open ? ' now' : ''}"><button class="opt" data-act="open" data-id="${esc(id)}"${id === shelf.open ? ' aria-current="true"' : ''}><span class="pics n${pics.length}">${pics.map(i => picture(i, pics.length > 1 ? 30 : 48)).join('') || ic('folder')}</span><span class="what"><strong>${esc(p.name || 'No name')}</strong><em>${plural(s.machines, 'Machine')}</em></span></button><button class="tool" data-act="pmenu" data-id="${esc(id)}" aria-label="Options for ${esc(p.name || 'this project')}" title="Options">${ic('dots')}</button></div>`;
  }).join('');
};

// Bring this device and the database together. What was changed on both sides is kept twice, never lost.
const merge = (docs, sure) => {
  const there = new Set();
  let swap = false, moved = '';
  for (const d of docs) {
    const got = d.data(); let stored = null;
    try { stored = JSON.parse(got.plan); } catch {}
    if (!valid(stored)) continue;
    there.add(d.id);
    const it = shelf.list[d.id], stamp = got.stamp || 0;
    if (it?.dirty && it.stamp !== stamp) {
      const twin = uid();
      shelf.list[twin] = { ...it, plan: { ...it.plan, name: `${it.plan.name} (this device)`.slice(0, 80) }, stamp: 0 };
      if (shelf.open === d.id) { shelf.open = twin; moved = it.plan.name; swap = true; }
    } else if (it && (it.dirty || it.stamp === stamp)) continue;
    else if (shelf.open === d.id) swap = true;
    shelf.list[d.id] = { plan: stored, stamp, edited: stamp };
  }
  // A project that was saved before and is gone now was deleted somewhere else.
  if (sure) for (const [id, it] of Object.entries(shelf.list)) if (it.stamp && !it.dirty && !there.has(id)) delete shelf.list[id];
  if (starter && there.size) { delete shelf.list[starter]; starter = null; }
  if (!Object.keys(shelf.list).length) { starter = uid(); shelf.list[starter] = { plan: example(), stamp: 0 }; }
  if (!shelf.list[shelf.open]) { shelf.open = ''; openProject(byDate()[0][0]); }
  else if (swap) { plan = shelf.list[shelf.open].plan; if (!moved) { past = []; future = []; } fresh = true; keepLocal(); render(); }
  if (moved) toast(`${moved} was changed on another device. Yours is kept as a copy`);
};
const connect = async () => {
  const db = await window.claude?.use?.('db').catch(() => null);
  if (!db) return;
  try {
    const table = db.collection('plans'), snap = await table.get(), old = !!snap.metadata?.fromCache;
    if (old && !snap.docs.length) return;
    base = { doc: id => db.doc('plans/' + id) };
    merge(snap.docs, !old);
    keepLocal();
    if (snap.docs.length) say('Saved');
    for (const id in shelf.list) if (shelf.list[id].dirty) push(id);
  } catch { cut = true; say('Saved on this device only'); }
};

const start = data => {
  let kept = null, before = null;
  try {
    alts = localStorage.getItem('planner-alts') !== '0';
    kept = JSON.parse(localStorage.getItem('planner-projects'));
    before = JSON.parse(localStorage.getItem('planner-plan'));
  } catch {}
  for (const [id, it] of Object.entries(kept?.list || {})) if (valid(it?.plan)) shelf.list[id] = { ...it, stamp: it.stamp || 0 };
  // The single plan from before there were projects becomes the first project.
  if (!kept && valid(before?.plan) && !before.plan.example) shelf.list.main = { plan: before.plan, stamp: before.stamp || 0, edited: before.stamp || Date.now(), dirty: !before.stamp };
  let id = data?.id || kept?.open;
  if (valid(data?.plan) && id) { shelf.list[id] ||= { stamp: 0 }; shelf.list[id].plan = data.plan; steps[id] = { past: data.past || [], future: data.future || [] }; }
  if (!Object.keys(shelf.list).length) { starter = uid(); shelf.list[starter] = { plan: example(), stamp: 0 }; }
  openProject(shelf.list[id] ? id : byDate()[0][0]);
  document.fonts?.ready.then(() => { if (drag) return; if (untouched()) fresh = true; render(); });
  stacked.addEventListener('change', render);
  let size = board.clientWidth;
  new ResizeObserver(() => { const w = board.clientWidth; if (w !== size && canvas()) { view.x += (w - size) / 2; look(); } size = w; }).observe(board);
  connect();
};
window.claude?.hot?.snapshot?.(() => ({ id: shelf.open, plan, past: past.slice(-20), future: future.slice(-20) }));
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
