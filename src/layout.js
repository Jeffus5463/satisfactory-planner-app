// Where the boxes go and how the lines run between them. No page code in here, so it can be tested on its own.
// A box is { key, x, y, w, h, inY: {part: y}, outY: {part: y} }, with inY and outY measured from its top.
const ROW_GAP = 32;

// Keep the order, keep the gaps, and otherwise sit as close as possible to the wished-for places.
const settle = (heights, gap, wish) => {
  let at = 0;
  const from = heights.map(h => { const v = at; at += h + gap; return v; }), pools = [];
  wish.forEach((w, i) => {
    pools.push({ sum: w - from[i], n: 1 });
    while (pools.length > 1 && pools.at(-2).sum / pools.at(-2).n > pools.at(-1).sum / pools.at(-1).n) {
      const last = pools.pop(); pools.at(-1).sum += last.sum; pools.at(-1).n += last.n;
    }
  });
  let i = 0;
  return pools.flatMap(p => Array.from({ length: p.n }, () => p.sum / p.n + from[i++]));
};

// Columns from left to right, ordered so that few lines cross and most run straight.
const arrange = (nodes, links) => {
  const ahead = links.filter(l => l.from.depth < l.to.depth), takes = new Map(nodes.map(n => [n, []])), feeds = new Map(nodes.map(n => [n, []]));
  ahead.forEach(l => { feeds.get(l.from).push(l.to); takes.get(l.to).push(l.from); });
  // Something with one source or none sits right before the first box that needs it.
  [...nodes].sort((a, b) => b.depth - a.depth).forEach(n => {
    n.col = n.depth;
    if (feeds.get(n).length && new Set(takes.get(n)).size < 2) n.col = Math.max(n.depth, Math.min(...feeds.get(n).map(m => m.col)) - 1);
  });
  const used = [...new Set(nodes.map(n => n.col))].sort((a, b) => a - b), cols = used.map(() => []);
  nodes.forEach(n => { n.col = used.indexOf(n.col); cols[n.col].push(n); });
  // A line that passes a column holds a place of its own in it, so it has room to get through.
  const edges = [], through = {}, busy = used.map(() => new Set());
  for (const { from, to, item } of ahead) {
    let last = from;
    for (let c = from.col + 1; c < to.col; c++) {
      const id = `${from.key} ${item} ${c}`;
      if (!through[id]) { cols[c].push(through[id] = { pass: true, h: 0, inY: {}, outY: {} }); edges.push([last, through[id], item]); }
      last = through[id];
    }
    edges.push([last, to, item]);
    for (let c = from.col; c < to.col; c++) busy[c].add(from.key + item);
  }
  const back = new Map(), next = new Map();
  cols.flat().forEach(n => { back.set(n, []); next.set(n, []); });
  edges.forEach(([a, b, i]) => { back.get(b).push([a, i]); next.get(a).push([b, i]); });
  // Parts go in low on a box and come out high. Lining up the tops instead keeps the board from climbing like stairs.
  const out = (n, i) => n.outY[i] ?? 0, into = (n, i) => n.lift === undefined ? n.inY[i] ?? 0 : n.inY[i] - n.lift;
  nodes.forEach(n => { const list = Object.values(n.inY); n.lift = n.outs.length && list.length ? Math.min(...list) - Math.min(...Object.values(n.outY)) : 0; });

  const number = () => cols.forEach(col => col.forEach((n, i) => { n.at = (i + .5) / col.length; n.no = i; }));
  const crossings = () => {
    let total = 0;
    const by = cols.map(() => []);
    edges.forEach(([a, b, i]) => { by[cols.findIndex(c => c.includes(a))].push([a.no, b.no + into(b, i) / 1e4]); });
    by.forEach(list => list.forEach(([a, b], k) => { for (let j = 0; j < k; j++) if ((list[j][0] - a) * (list[j][1] - b) < 0) total++; }));
    return total;
  };
  number();
  let best = crossings(), order = cols.map(c => [...c]);
  for (let round = 0; round < 10 && best; round++) {
    const right = round % 2 === 0;
    (right ? cols : [...cols].reverse()).forEach(col => {
      const near = right ? back : next;
      const mean = n => { const list = near.get(n); return list.length ? list.reduce((t, [m, i]) => t + m.at + (right ? out(m, i) : into(m, i)) / 1e5, 0) / list.length : n.at; };
      const m = new Map(col.map(n => [n, mean(n)]));
      col.sort((a, b) => m.get(a) - m.get(b));
      col.forEach((n, i) => { n.at = (i + .5) / col.length; n.no = i; });
    });
    const now = crossings();
    if (now < best) { best = now; order = cols.map(c => [...c]); }
  }
  order.forEach((c, i) => { cols[i] = c; });
  number();

  cols.forEach(col => { let y = 0; col.forEach(n => { n.y = y; y += n.h + ROW_GAP; }); });
  for (let round = 0; round < 12; round++) {
    const side = round > 9 ? 2 : round % 2;
    (side === 1 ? [...cols].reverse() : cols).forEach(col => {
      const wish = col.map(n => {
        const list = [...(side !== 1 ? back.get(n).map(([m, i]) => m.y + out(m, i) - into(n, i)) : []), ...(side !== 0 ? next.get(n).map(([m, i]) => m.y + into(m, i) - out(n, i)) : [])];
        return list.length ? list.reduce((a, b) => a + b, 0) / list.length : n.y;
      });
      settle(col.map(n => n.h), ROW_GAP, wish).forEach((y, i) => { col[i].y = y; });
    });
  }
  let x = 0;
  cols.forEach((col, c) => {
    const w = Math.max(...col.map(n => n.w || 0));
    col.forEach(n => { n.x = x; });
    x += w + 92 + 12 * Math.max(0, busy[c].size - 2);
  });
  const top = Math.min(...nodes.map(n => n.y));
  nodes.forEach(n => { n.x = Math.round(n.x); n.y = Math.round(n.y - top); });
};

// Boxes side by side leave room for a line to turn between them.
const ASIDE = 48;
const hits = (a, b) => a.x < b.x + b.w + ASIDE && b.x < a.x + a.w + ASIDE && a.y < b.y + b.h + 12 && b.y < a.y + a.h + 12;
// With boxes placed by hand: one that is in the way moves over a little, or down, so none ever overlap.
const spread = (nodes, still) => {
  const done = still ? [still] : [];
  nodes.filter(n => n !== still).sort((a, b) => a.y - b.y || a.x - b.x).forEach(n => {
    for (let hit, i = 0; hit = done.find(d => hits(n, d)); i++) {
      const right = hit.x + hit.w + ASIDE - n.x, left = n.x + n.w + ASIDE - hit.x, down = hit.y + hit.h + ROW_GAP - n.y;
      if (i < 6 && Math.min(right, left) < Math.min(down, 90)) n.x += right < left ? right : -left; else n.y += down;
    }
    done.push(n);
  });
};
// A place for a new box on a board arranged by hand: right of what feeds it, or left of what uses it.
const findPlace = (n, placed, links) => {
  const from = links.filter(l => l.to === n && placed.includes(l.from)).map(l => l.from), to = links.filter(l => l.from === n && placed.includes(l.to)).map(l => l.to);
  if (from.length) { const m = from.reduce((a, b) => b.x + b.w > a.x + a.w ? b : a); n.x = m.x + m.w + 104; n.y = m.y; }
  else if (to.length) { const m = to.reduce((a, b) => b.x < a.x ? b : a); n.x = m.x - n.w - 104; n.y = m.y; }
  else { n.x = placed.length ? Math.min(...placed.map(p => p.x)) : 0; n.y = placed.length ? Math.max(...placed.map(p => p.y + p.h)) + ROW_GAP : 0; }
  for (let hit; hit = placed.find(p => hits(n, p));) n.y = hit.y + hit.h + ROW_GAP;
};

// ---------- Lines ----------
// Every part gets one line that branches, runs level or upright, and keeps clear of the boxes.
const OUT = 36, IN = 24, SIDE = 16;
const route = (boxes, nets) => {
  const uniq = list => list.sort((a, b) => a - b).filter((v, i, all) => !i || v - all[i - 1] > .5);
  const xs = uniq(boxes.flatMap(b => [b.x - IN, b.x + b.w + OUT])), ys = uniq([...boxes.flatMap(b => [b.y - SIDE, b.y + b.h + SIDE]), ...nets.flatMap(n => [...n.from, ...n.to].map(p => p.y))]);
  const X = xs.length, Y = ys.length, find = (list, v) => { let a = 0, b = list.length - 1; while (a < b) { const m = a + b >> 1; if (list[m] < v - .5) a = m + 1; else b = m; } return a; };
  // Steps to the right (H) and down (V) that a box is in the way of.
  const noH = new Uint8Array(X * Y), noV = new Uint8Array(X * Y);
  for (const b of boxes) {
    const x0 = b.x - 6, x1 = b.x + b.w + 6, y0 = b.y - 6, y1 = b.y + b.h + 6;
    for (let j = 0; j < Y; j++) for (let i = 0; i < X; i++) {
      if (i + 1 < X && ys[j] > y0 && ys[j] < y1 && xs[i] < x1 && xs[i + 1] > x0) noH[j * X + i] = 1;
      if (j + 1 < Y && xs[i] > x0 && xs[i] < x1 && ys[j] < y1 && ys[j + 1] > y0) noV[j * X + i] = 1;
    }
  }
  // How many other lines already run level or upright through each point.
  const useH = new Uint8Array(X * Y), useV = new Uint8Array(X * Y);
  const cost = new Float64Array(X * Y * 2), prev = new Int32Array(X * Y * 2);
  const search = (starts, goals) => {
    cost.fill(Infinity); prev.fill(-1);
    const one = goals.size === 1 ? [...goals][0] : -1, gx = one < 0 ? 0 : xs[one % X], gy = one < 0 ? 0 : ys[one / X | 0];
    const guess = p => one < 0 ? 0 : Math.abs(xs[p % X] - gx) + Math.abs(ys[p / X | 0] - gy);
    const heap = [], push = (s, f) => { let i = heap.length; heap.push([f, s]); while (i) { const up = i - 1 >> 1; if (heap[up][0] <= f) break; heap[i] = heap[up]; i = up; } heap[i] = [f, s]; };
    const pull = () => { const top = heap[0], last = heap.pop(), n = heap.length; if (n) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= n) break; if (k + 1 < n && heap[k + 1][0] < heap[k][0]) k++; if (heap[k][0] >= last[0]) break; heap[i] = heap[k]; i = k; } heap[i] = last; } return top; };
    for (const [s, c] of starts) if (c < cost[s]) { cost[s] = c; push(s, c + guess(s >> 1)); }
    while (heap.length) {
      const [f, s] = pull(), p = s >> 1, o = s & 1, g = cost[s];
      if (f > g + guess(p) + 1e-6) continue;
      if (goals.has(p) && (o === 0 || one < 0)) { const way = [s]; while (prev[way[0]] >= 0) way.unshift(prev[way[0]]); return way.map(v => v >> 1).filter((v, i, all) => v !== all[i - 1]); }
      const go = (q, no, d, len) => {
        const own = d ? useV : useH, across = d ? useH : useV;
        const c = g + len + (own[p] && own[q] ? 14 + len * .4 : 0) + across[q] * 16, t = q * 2 + d;
        if (!no && c < cost[t] - 1e-9) { cost[t] = c; prev[t] = s; push(t, c + guess(q)); }
      };
      const i = p % X, j = p / X | 0;
      if (o === 0) { if (i + 1 < X) go(p + 1, noH[p], 0, xs[i + 1] - xs[i]); if (i) go(p - 1, noH[p - 1], 0, xs[i] - xs[i - 1]); }
      else { if (j + 1 < Y) go(p + X, noV[p], 1, ys[j + 1] - ys[j]); if (j) go(p - X, noV[p - X], 1, ys[j] - ys[j - 1]); }
      if (g + 40 < cost[s ^ 1] - 1e-9) { cost[s ^ 1] = g + 40; prev[s ^ 1] = s; push(s ^ 1, g + 40 + guess(p)); }
    }
    return null;
  };

  const runs = [], done = [];
  const far = n => Math.max(...n.to.map(q => Math.min(...n.from.map(p => Math.abs(p.x - q.x) + Math.abs(p.y - q.y)))));
  for (const net of [...nets].sort((a, b) => far(a) - far(b))) {
    const spot = (p, out) => find(ys, p.y) * X + find(xs, p.x + (out ? OUT : -IN)), gone = new Map(), onto = new Map(), paths = [];
    const near = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    const main = net.from.reduce((a, b) => net.to.reduce((t, q) => t + near(b, q), 0) < net.to.reduce((t, q) => t + near(a, q), 0) ? b : a), start = spot(main, true);
    gone.set(start, [-1, 0]);
    for (const q of [...net.to].sort((a, b) => near(main, a) - near(main, b))) {
      const way = search([...gone].map(([p, [, o]]) => [p * 2 + o, 0]), new Set([spot(q)]));
      if (!way) { paths.push({ net, from: main, to: q, end: q }); continue; }
      const head = [];
      for (let p = gone.get(way[0])[0]; p >= 0; p = gone.get(p)[0]) head.unshift(p);
      way.forEach((p, i) => { if (i && !gone.has(p)) gone.set(p, [way[i - 1], Math.abs(p - way[i - 1]) === 1 ? 0 : 1]); if (i) onto.set(way[i - 1], p); });
      paths.push({ net, from: main, to: q, end: q, way: [...head, ...way] });
    }
    // More makers of the same part join the line that is already there.
    for (const m of net.from) if (m !== main) {
      const way = search([[spot(m, true) * 2, 0]], new Set(gone.keys()));
      if (!way) { paths.push({ net, from: m, to: net.to[0], end: net.to[0] }); continue; }
      const seen = new Set(way);
      for (let p = onto.get(way.at(-1)); p !== undefined && !seen.has(p); p = onto.get(p)) { way.push(p); seen.add(p); }
      const end = net.to.find(q => spot(q) === way.at(-1));
      way.forEach((p, i) => { if (i && !gone.has(p)) { gone.set(p, [way[i - 1], Math.abs(p - way[i - 1]) === 1 ? 0 : 1]); onto.set(way[i - 1], p); } });
      paths.push({ net, from: m, to: end || net.to[0], end, way });
    }
    // Turn the steps into straight runs that can be moved sideways later.
    const link = [new Map(), new Map()], top = (map, p) => { while (map.get(p) !== p) p = map.get(p); return p; };
    const join = (d, a, b) => { const map = link[d]; for (const p of [a, b]) if (!map.has(p)) map.set(p, p); map.set(top(map, a), top(map, b)); };
    const isLevel = (a, b) => Math.abs(a - b) === 1;
    for (const { way } of paths) if (way) { join(0, way[0], way[0]); join(0, way.at(-1), way.at(-1)); way.forEach((p, i) => { if (i) join(isLevel(p, way[i - 1]) ? 0 : 1, way[i - 1], p); }); }
    const made = [new Map(), new Map()], runAt = (d, p) => {
      const id = top(link[d], p);
      if (!made[d].has(id)) { const r = { net, d, at: d ? xs[p % X] : ys[p / X | 0], ends: [], near: new Set() }; made[d].set(id, r); runs.push(r); }
      return made[d].get(id);
    };
    for (const path of paths) if (path.way) {
      const { way } = path, list = [runAt(0, way[0])];
      way.forEach((p, i) => { if (i) { const r = runAt(isLevel(p, way[i - 1]) ? 0 : 1, p); if (r !== list.at(-1)) list.push(r); } });
      if (path.end) { const r = runAt(0, way.at(-1)); if (r !== list.at(-1)) list.push(r); }
      list[0].fixed = true; list[0].ends.push(path.from.x);
      if (path.end) { list.at(-1).fixed = true; list.at(-1).ends.push(path.end.x); }
      list.forEach((r, i) => { if (i) { r.near.add(list[i - 1]); list[i - 1].near.add(r); } });
      path.runs = list;
    }
    for (const d of [0, 1]) for (const p of link[d].keys()) (d ? useV : useH)[p]++;
    done.push(...paths);
  }

  // Slide runs apart, so that no two lines lie on top of each other and few cross.
  const measure = r => { let a = Infinity, b = -Infinity; for (const n of r.near) { if (n.at < a) a = n.at; if (n.at > b) b = n.at; } for (const e of r.ends) { if (e < a) a = e; if (e > b) b = e; } r.a = a; r.b = b; };
  const moveTo = (r, v) => { r.at = v; for (const n of r.near) measure(n); };
  const clash = (r, others) => {
    let bad = 0;
    for (const o of others) {
      if (o.net === r.net) continue;
      if (o.d === r.d) { const gap = Math.abs(o.at - r.at); if (gap < 10 && r.a < o.b + 6 && o.a < r.b + 6) bad += 160 - gap * 8; }
      else if (o.at > r.a && o.at < r.b && r.at > o.a && r.at < o.b) bad += 18;
    }
    return bad;
  };
  // How far a run can slide before it meets a box.
  const limits = r => {
    let lo = r.at - 90, hi = r.at + 90;
    for (const q of boxes) {
      const [q0, q1, p0, p1] = r.d ? [q.y, q.y + q.h, q.x, q.x + q.w] : [q.x, q.x + q.w, q.y, q.y + q.h];
      if (q1 + 6 < r.a || q0 - 6 > r.b) continue;
      if (p1 <= r.at) lo = Math.max(lo, p1 + (r.d ? 30 : 9)); else if (p0 >= r.at) hi = Math.min(hi, p0 - (r.d ? 15 : 9));
    }
    return [lo, hi];
  };
  const loose = runs.filter(r => !r.fixed), around = r => [r, ...r.near];
  const trouble = (set, others) => set.reduce((t, k) => t + clash(k, others), 0);
  runs.forEach(measure);
  const slide = d => loose.forEach(r => {
    if (r.d !== d) return;
    const home = r.at, set = around(r), others = runs.filter(o => o.net !== r.net);
    let best = trouble(set, others), at = home;
    if (!best) return;
    const [lo, hi] = limits(r);
    for (let v = 6; v <= 90; v += 6) for (const w of [home + v, home - v]) if (w >= lo && w <= hi && v * .12 < best) {
      moveTo(r, w);
      const bad = v * .12 + trouble(set, others);
      if (bad < best - 1e-6) { best = bad; at = w; }
    }
    moveTo(r, at);
  });
  // Two lines in the same gap may cross only because of the lanes they took. Trade lanes where that helps.
  const trade = () => loose.forEach((r, i) => {
    for (let k = 0; k < i; k++) {
      const o = loose[k], x = r.at, y = o.at;
      if (o.d !== r.d || o.net === r.net || Math.abs(x - y) > 70 || r.a > o.b || o.a > r.b) continue;
      const set = [...new Set([...around(r), ...around(o)])], before = trouble(set, runs);
      if (!before) continue;
      const [a, b] = limits(r), [c, e] = limits(o);
      if (y < a || y > b || x < c || x > e) continue;
      moveTo(r, y); moveTo(o, x);
      if (trouble(set, runs) >= before) { moveTo(r, x); moveTo(o, y); }
    }
  });
  slide(1); slide(0); trade(); slide(1); slide(0); trade(); slide(1);
  return done.map(({ net, from, to, end, runs: list }) => {
    if (!list) return { net, from, to, points: null };
    const pts = [[from.x, from.y]];
    list.forEach((r, i) => { if (i) { const l = list[i - 1]; pts.push(r.d ? [r.at, l.at] : [l.at, r.at]); } });
    pts.push(end ? [end.x, end.y] : pts.at(-1));
    return { net, from, to, points: pts };
  });
};

// A line with rounded corners.
const pathOf = (pts, r = 12) => {
  const list = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > .5);
  return list.map(([x, y], i) => {
    if (!i) return `M${x} ${y}`;
    if (i === list.length - 1) return `L${x} ${y}`;
    const [a, b] = list[i - 1], [c, d] = list[i + 1], one = Math.hypot(x - a, y - b), two = Math.hypot(c - x, d - y), k = Math.min(r, one / 2, two / 2);
    return `L${x + (a - x) / one * k} ${y + (b - y) / one * k}Q${x} ${y} ${x + (c - x) / two * k} ${y + (d - y) / two * k}`;
  }).join('');
};
