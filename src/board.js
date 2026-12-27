// The board: places the boxes, draws the lines, and handles moving, zooming and dragging.
const board = $('#board'), flow = $('#flow');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const FAR = .6;
const domId = n => ({ card: 'c-', source: 'c-', goal: 'g-' }[n.kind] || '') + n.key;
// spots: where each box was drawn last, by its id on the page.
let spots = {}, hold = null, view = { x: 0, y: 0, k: 1 }, fresh = true, drag = null;
const canvas = () => !stacked.matches && !bare;

const measure = n => {
  const el = n.el;
  n.w = el.offsetWidth; n.h = el.offsetHeight; n.inY = {}; n.outY = {};
  const middle = e => e.offsetTop + e.offsetHeight / 2;
  el.querySelectorAll('[data-in]').forEach(e => { n.inY[e.dataset.in] = middle(e); });
  n.outs.forEach(i => { const e = el.querySelector(`[data-out="${i}"]`); n.outY[i] = e ? middle(e) : 44; });
};
const putDown = n => { n.el.style.left = n.x + 'px'; n.el.style.top = n.y + 'px'; };

const setOut = () => {
  board.classList.toggle('free', canvas());
  $('#zoom').hidden = !canvas();
  $('#tidy').hidden = !plan.at;
  if (!canvas()) {
    board.classList.remove('far'); flow.style.transform = '';
    if (flash) { const el = document.getElementById(flash); if (el) { blink(el); el.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); } }
    flash = null; fresh = true;
    return;
  }
  const { nodes, links } = net;
  board.classList.remove('far');
  nodes.forEach(n => { n.el = document.getElementById(domId(n)); });
  nodes.forEach(measure);
  if (plan.at) {
    const known = nodes.filter(n => plan.at[n.key]);
    known.forEach(n => { [n.x, n.y] = plan.at[n.key]; });
    spread(known);
    nodes.forEach(n => { if (!known.includes(n)) { findPlace(n, known, links); known.push(n); plan.at[n.key] = [Math.round(n.x), Math.round(n.y)]; } });
  } else arrange(nodes, links);
  const old = hold && spots[hold], same = old && nodes.find(n => domId(n) === hold);
  if (same) { view.x += (old[0] - same.x) * view.k; view.y += (old[1] - same.y) * view.k; }
  spots = {};
  nodes.forEach(n => { spots[domId(n)] = [n.x, n.y]; n.el.style.setProperty('--h', n.h + 'px'); putDown(n); });
  if (fresh) { fresh = false; open(); } else look();
  wires();
  if (flash) { const n = nodes.find(m => domId(m) === flash); if (n) { blink(n.el); show(n); } flash = null; }
};
const blink = el => { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); };

// ---------- Lines ----------
const LANES = 9;
let laneOf = {}, routed = { key: '', lines: [] }, lit = null;
// A part keeps its colour while the page is open. New parts take the colour used least.
const colours = items => {
  const count = Array(LANES).fill(0);
  items.forEach(i => { if (i in laneOf) count[laneOf[i]]++; });
  items.forEach(i => { if (!(i in laneOf)) { const k = count.indexOf(Math.min(...count)); laneOf[i] = k; count[k]++; } });
};
const wires = () => {
  const svg = $('#wires'), nets = {};
  if (!svg) return;
  for (const { from, to, item } of net.links) { const t = nets[item] ||= { item, a: new Set(), b: new Set() }; t.a.add(from); t.b.add(to); }
  const list = Object.values(nets).map(t => ({
    item: t.item,
    from: [...t.a].map(n => ({ x: n.x + n.w, y: n.y + n.outY[t.item], n: domId(n), planned: n.kind === 'ghost' })),
    to: [...t.b].map(n => ({ x: n.x, y: n.y + n.inY[t.item], n: domId(n), planned: n.kind === 'ghost' }))
  }));
  // A box held above another one hides it, so its lines may pass there until it is put down.
  const held = drag?.on && drag.node, solid = net.nodes.filter(n => !held || n === held || !hits(n, held));
  const key = JSON.stringify([solid.map(n => [n.x, n.y, n.w, n.h]), list]);
  if (key !== routed.key) routed = { key, lines: route(solid, list) };
  colours(list.map(t => t.item));
  svg.innerHTML = list.map(({ item }) => {
    const lines = routed.lines.filter(l => l.net.item === item).map(l => {
      const { from: a, to: b } = l, m = Math.max(60, Math.abs(b.x - a.x) / 2);
      return { ...l, d: l.points ? pathOf(l.points) : `M${a.x} ${a.y}C${a.x + m} ${a.y} ${b.x - m} ${b.y} ${b.x} ${b.y}` };
    });
    const tips = [...new Map(lines.map(l => [l.to.n, l])).values()];
    return `<g data-item="${item}" class="${isShort(sol, item) ? 'short' : ''}" style="--c:var(--l${laneOf[item]})"><title>${label(item)}</title>${lines.map(l => `<path class="under" d="${l.d}"/>`).join('')}${
      lines.map(l => `<path class="line${l.from.planned || l.to.planned ? ' plan' : ''}" data-a="${l.from.n}" data-b="${l.to.n}" d="${l.d}"/>`).join('')}${
      tips.map(({ from, to }) => `<path class="tip" data-a="${from.n}" data-b="${to.n}" d="M${to.x + 1} ${to.y}l-11 -7v14z"/>`).join('')}${lines.map(l => `<path class="grab" d="${l.d}"/>`).join('')}</g>`;
  }).join('');
  light();
};
// Pointing at a box or a line keeps its lines bright and fades the rest.
const light = () => {
  const svg = $('#wires');
  if (!svg) return;
  let any = false;
  svg.querySelectorAll('.line, .tip').forEach(p => {
    const on = !!lit && (lit.item ? p.parentNode.dataset.item === lit.item : p.dataset.a === lit.box || p.dataset.b === lit.box);
    p.classList.toggle('on', on); any ||= on;
  });
  svg.classList.toggle('lit', any);
};
const setLit = e => {
  const box = e?.target.closest?.('.card')?.id, item = e?.target.closest?.('#wires g')?.dataset.item, next = box ? { box } : item ? { item } : null;
  if (JSON.stringify(next) !== JSON.stringify(lit)) { lit = next; light(); }
};
board.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && !drag) setLit(e); });
board.addEventListener('pointerleave', () => { if (!drag) setLit(null); });

// ---------- Looking around ----------
let gliding = 0;
const look = () => {
  const { x, y, k } = view;
  flow.style.transform = `translate(${x}px,${y}px) scale(${k})`;
  board.style.backgroundPosition = `${x}px ${y}px`;
  board.style.backgroundSize = `${96 * k}px ${96 * k}px`;
  board.classList.toggle('far', k < FAR);
};
const stay = () => { cancelAnimationFrame(gliding); };
const glide = to => {
  stay();
  const from = { ...view }, begin = performance.now(), time = calm.matches || document.hidden ? 0 : 240;
  const step = now => {
    const t = time ? Math.min(1, Math.max(0, now - begin) / time) : 1, e = 1 - (1 - t) ** 3;
    view = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, k: from.k + (to.k - from.k) * e };
    look();
    if (t < 1) gliding = requestAnimationFrame(step);
  };
  step(begin);
};
const clampK = k => Math.max(.12, Math.min(1.6, k));
// Zoom while the point under the pointer stays where it is.
const zoomAt = (px, py, k) => { const f = k / view.k; return { x: px - (px - view.x) * f, y: py - (py - view.y) * f, k }; };
const zoomTo = f => glide(zoomAt(board.clientWidth / 2, board.clientHeight / 2, clampK(view.k * f)));
// The part of the board that the floating buttons leave free.
const room = () => ({ l: 32, t: 28, r: board.clientWidth - 76, b: board.clientHeight - 128 });
const extent = () => {
  const list = net.nodes;
  return { x: Math.min(...list.map(n => n.x)), y: Math.min(...list.map(n => n.y)), r: Math.max(...list.map(n => n.x + n.w)), b: Math.max(...list.map(n => n.y + n.h)) };
};
const fitted = least => {
  const e = extent(), q = room(), w = e.r - e.x, h = e.b - e.y, k = Math.max(least, Math.min(1, (q.r - q.l) / w, (q.b - q.t) / h));
  const put = (size, a, b, low) => size * k <= b - a + 1 ? a + (b - a - size * k) / 2 - low * k : a - low * k;
  return { k, x: put(w, q.l, q.r, e.x), y: put(h, q.t, q.b, e.y) };
};
const fit = smooth => { if (!canvas()) return; const to = fitted(.12); if (smooth) glide(to); else { stay(); view = to; look(); } };
// A project opens at a size that can be read. If it is wider than that, it starts at the resources.
let opened = '';
const open = () => { stay(); view = fitted(.8); look(); opened = JSON.stringify(view); };
const untouched = () => JSON.stringify(view) === opened;
// Bring a box into sight with as little movement as possible.
const show = n => {
  const q = room(), { x, y, k } = view, l = n.x * k + x, t = n.y * k + y, r = l + (n.w + 20) * k, b = t + n.h * k;
  const dx = l < q.l || r - l > q.r - q.l ? q.l - l : r > q.r ? q.r - r : 0, dy = t < q.t || b - t > q.b - q.t ? q.t - t : b > q.b ? q.b - b : 0;
  if (dx || dy) glide({ x: x + dx, y: y + dy, k });
};
const nodeOf = el => el && net.nodes.find(n => n.el === el);

let wheelAt = 0, wheelMoves = false;
board.addEventListener('wheel', e => {
  if (!canvas()) return;
  e.preventDefault(); stay();
  const size = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1, dx = e.deltaX * size, dy = e.deltaY * size;
  // A touchpad sends many small steps and moves the board. A mouse wheel sends big ones and zooms.
  if (e.timeStamp - wheelAt > 250) wheelMoves = e.deltaMode === 0 && (dx !== 0 || Math.abs(dy) < 40);
  wheelAt = e.timeStamp;
  if (e.ctrlKey || e.metaKey) { const b = board.getBoundingClientRect(); view = zoomAt(e.clientX - b.left, e.clientY - b.top, clampK(view.k * Math.exp(-dy * (Math.abs(dy) < 40 ? .01 : .0018)))); }
  else if (e.shiftKey) view.x -= dx || dy;
  else if (wheelMoves) { view.x -= dx; view.y -= dy; }
  else { const b = board.getBoundingClientRect(); view = zoomAt(e.clientX - b.left, e.clientY - b.top, clampK(view.k * Math.exp(-dy * .0018))); }
  look();
}, { passive: false });

// ---------- Dragging ----------
const fingers = new Map();
const pinchOf = () => { const [a, b] = [...fingers.values()], o = board.getBoundingClientRect(); return { x: (a[0] + b[0]) / 2 - o.left, y: (a[1] + b[1]) / 2 - o.top, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 }; };
let pinch = null, redraw = 0;
const saveSpots = () => { plan.at = { ...plan.at, ...Object.fromEntries(net.nodes.map(n => [n.key, [Math.round(n.x), Math.round(n.y)]])) }; };
const letGo = () => {
  const d = drag; drag = null;
  board.classList.remove('moving');
  if (!d?.on || !d.node) return;
  d.node.el.classList.remove('held');
  spread(net.nodes, d.node);
  saveSpots();
  net.nodes.forEach(n => { spots[domId(n)] = [n.x, n.y]; putDown(n); });
  $('#tidy').hidden = false;
  cancelAnimationFrame(redraw); wires(); save();
};
board.addEventListener('pointerdown', e => {
  if (!canvas() || e.button > 1) return;
  stay();
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size === 2) { letGo(); pinch = pinchOf(); return; }
  if (e.button === 1) e.preventDefault();
  else if (e.target.closest('button, input, label')) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, node: e.button ? null : nodeOf(e.target.closest('.card')), on: false, touch: e.pointerType !== 'mouse', event: e };
});
addEventListener('pointermove', e => {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch) {
    if (fingers.size < 2) return;
    const now = pinchOf(), to = zoomAt(pinch.x, pinch.y, clampK(view.k * now.d / pinch.d));
    view = { ...to, x: to.x + now.x - pinch.x, y: to.y + now.y - pinch.y };
    pinch = now; look();
    return;
  }
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y, n = drag.node;
  if (!drag.on) {
    if (Math.hypot(dx, dy) < (drag.touch ? 8 : 4)) return;
    drag.on = true;
    board.setPointerCapture(e.pointerId);
    board.classList.add('moving');
    if (n) { remember(); delete plan.example; $('#undo').disabled = false; $('#redo').disabled = true; n.el.classList.add('held'); drag.from = [n.x, n.y]; setLit({ target: n.el }); }
    else drag.from = [view.x, view.y];
  }
  if (!n) { view.x = drag.from[0] + dx; view.y = drag.from[1] + dy; look(); return; }
  let x = drag.from[0] + dx / view.k, y = drag.from[1] + dy / view.k;
  // Line up with the edges of other boxes when close to them.
  const near = 8 / view.k, others = net.nodes.filter(m => m !== n);
  const line = (v, at) => { const m = others.reduce((best, o) => Math.abs(o[at] - v) < Math.abs(best - v) ? o[at] : best, Infinity); return Math.abs(m - v) < near ? m : v; };
  n.x = line(x, 'x'); n.y = line(y, 'y');
  putDown(n);
  cancelAnimationFrame(redraw); redraw = requestAnimationFrame(wires);
});
const lift = e => {
  if (!fingers.delete(e.pointerId)) return;
  if (pinch) { if (fingers.size < 2) pinch = null; drag = null; return; }
  if (!drag || drag.id !== e.pointerId) return;
  const { on, node, touch, event } = drag;
  letGo();
  if (on || e.type !== 'pointerup') return;
  if (node && view.k < FAR) glide({ k: 1, x: board.clientWidth / 2 - (node.x + node.w / 2), y: (board.clientHeight - 100) / 2 - (node.y + node.h / 2) });
  else if (touch) setLit(event);
};
addEventListener('pointerup', lift);
addEventListener('pointercancel', lift);
board.addEventListener('mousedown', e => { if (e.button === 1 && canvas()) e.preventDefault(); });

// Moving with Tab or typing into a box that is out of sight brings it back.
board.addEventListener('focusin', e => {
  const n = canvas() && nodeOf(e.target.closest('.card'));
  if (!n || drag) return;
  const q = e.target.getBoundingClientRect(), o = board.getBoundingClientRect();
  if (q.left < o.left || q.right > o.right || q.top < o.top || q.bottom > o.bottom) show(n);
});
document.addEventListener('keydown', e => {
  if (!canvas() || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input, dialog')) return;
  const move = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
  if (e.key === '+' || e.key === '=') zoomTo(1.25);
  else if (e.key === '-') zoomTo(.8);
  else if (e.key === '0') fit(true);
  else if (move) { stay(); view.x += move[0] * 80; view.y += move[1] * 80; look(); }
  else return;
  e.preventDefault();
});
