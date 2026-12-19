// Pure game engine: map + vim motions. No DOM, so it runs in node for tests/par solving.
// Map chars: '#' wall, ' ' floor, '*' gem (collect all to clear), '@' start, anything else = solid-free "text" you can stand on.
// Word motions treat ' ' and '#' as blanks; landing on '#' is not allowed.

export function parseLevel(src) {
  let lines = src.replace(/^\n|\n$/g, '').split('\n');
  // Strip the outer wall frame: buffer edges are the boundary, so 0 / gg / G land on real cells.
  const allWall = l => /^#+$/.test(l);
  if (allWall(lines[0])) lines = lines.slice(1);
  if (allWall(lines[lines.length - 1])) lines = lines.slice(0, -1);
  if (lines.every(l => l[0] === '#')) lines = lines.map(l => l.slice(1));
  if (lines.every(l => l.endsWith('#'))) lines = lines.map(l => l.slice(0, -1));
  const w = Math.max(...lines.map(l => l.length));
  let start = [0, 0];
  const grid = lines.map((l, r) => {
    const row = l.padEnd(w, ' ').split('');
    const c = row.indexOf('@');
    if (c >= 0) { start = [r, c]; row[c] = ' '; }
    return row;
  });
  const gems = [];
  grid.forEach((row, r) => row.forEach((ch, c) => { if (ch === '*') gems.push([r, c]); }));
  return { grid, start, gems };
}

const isBlank = ch => ch === ' ' || ch === '#' || ch === undefined;
const isKw = ch => /[A-Za-z0-9_*]/.test(ch);
const cls = ch => (isBlank(ch) ? 0 : isKw(ch) ? 1 : 2);

// Character at a position given which gems are already collected.
export function charAt(lv, mask, r, c) {
  const ch = lv.grid[r]?.[c];
  if (ch === '*') {
    const i = lv.gems.findIndex(([gr, gc]) => gr === r && gc === c);
    if (mask & (1 << i)) return ' ';
  }
  return ch;
}

// Flatten to a linear buffer for word motions (newline between rows acts as blank).
function linear(lv, mask) {
  const H = lv.grid.length, W = lv.grid[0].length;
  const at = i => {
    const r = Math.floor(i / (W + 1)), c = i % (W + 1);
    return c === W ? ' ' : charAt(lv, mask, r, c);
  };
  return { n: H * (W + 1), at, toPos: i => [Math.floor(i / (W + 1)), i % (W + 1)], toIdx: (r, c) => r * (W + 1) + c };
}

function wordMotion(lv, mask, [r, c], kind, big) {
  const L = linear(lv, mask);
  const k = ch => (big ? (isBlank(ch) ? 0 : 1) : cls(ch));
  let i = L.toIdx(r, c);
  if (kind === 'w') {
    const k0 = k(L.at(i));
    if (k0) while (i < L.n && k(L.at(i)) === k0) i++;
    while (i < L.n && k(L.at(i)) === 0) i++;
    if (i >= L.n) return null;
  } else if (kind === 'e') {
    i++;
    while (i < L.n && k(L.at(i)) === 0) i++;
    if (i >= L.n) return null;
    const k0 = k(L.at(i));
    while (i + 1 < L.n && k(L.at(i + 1)) === k0) i++;
  } else if (kind === 'b') {
    i--;
    while (i >= 0 && k(L.at(i)) === 0) i--;
    if (i < 0) return null;
    const k0 = k(L.at(i));
    while (i - 1 >= 0 && k(L.at(i - 1)) === k0) i--;
  }
  return L.toPos(i);
}

const ok = (lv, mask, r, c) => {
  const ch = charAt(lv, mask, r, c);
  return ch !== undefined && ch !== '#';
};

// Apply one complete command {count, op, arg}. Returns new [r,c] or null if it fails.
export function move(lv, mask, pos, cmd) {
  const { op, arg } = cmd;
  const n = cmd.count || 1;
  const [r, c] = pos;
  const W = lv.grid[0].length, H = lv.grid.length;
  const row = r2 => lv.grid[r2].map((_, cc) => charAt(lv, mask, r2, cc));
  const step = { h: [0, -1], j: [1, 0], k: [-1, 0], l: [0, 1] }[op];
  if (step) {
    // counted steps stop before a wall (friendlier than vim's all-or-nothing)
    let p = pos, moved = false;
    for (let i = 0; i < n; i++) {
      const q = [p[0] + step[0], p[1] + step[1]];
      if (q[0] < 0 || q[0] >= H || q[1] < 0 || q[1] >= W || !ok(lv, mask, ...q)) break;
      p = q; moved = true;
    }
    return moved ? p : null;
  }
  let p = pos;
  if ('wbeWBE'.includes(op)) {
    for (let i = 0; i < n; i++) {
      const q = wordMotion(lv, mask, p, op.toLowerCase(), op === op.toUpperCase());
      if (!q) break;
      p = q;
    }
  } else if (op === '0') p = [r, 0];
  else if (op === '^') { const i = row(r).findIndex(ch => !isBlank(ch)); p = [r, i < 0 ? 0 : i]; }
  else if (op === '$') { const cs = row(r); let i = W - 1; while (i > 0 && isBlank(cs[i])) i--; p = [r, i]; }
  else if (op === 'gg' || op === 'G') {
    const tr = cmd.count ? Math.min(cmd.count, H) - 1 : op === 'gg' ? 0 : H - 1;
    const i = row(tr).findIndex(ch => !isBlank(ch));
    p = [tr, i < 0 ? 0 : i];
  } else if ('fFtT'.includes(op)) {
    const cs = row(r), dir = op === 'f' || op === 't' ? 1 : -1;
    let i = c;
    for (let k = 0; k < n; k++) {
      let j = i + dir;
      while (j >= 0 && j < W && cs[j] !== arg) j += dir;
      if (j < 0 || j >= W) return null;
      i = j;
    }
    if (op === 't') i -= 1;
    if (op === 'T') i += 1;
    p = [r, i];
  } else return null;
  if (p[0] === r && p[1] === c) return null;
  return ok(lv, mask, ...p) ? p : null;
}

// Collect a gem if standing on one. Returns new mask.
export function collect(lv, mask, [r, c]) {
  const i = lv.gems.findIndex(([gr, gc]) => gr === r && gc === c);
  return i >= 0 ? mask | (1 << i) : mask;
}

// Key parser: feed keys one at a time, get a command when complete.
export function createParser() {
  let buf = '';
  return {
    get pending() { return buf; },
    reset() { buf = ''; },
    feed(key) {
      buf += key;
      const m = buf.match(/^([1-9][0-9]*)?(.*)$/);
      const count = m[1] ? parseInt(m[1], 10) : 0;
      const rest = m[2];
      if (rest === '') return null; // just digits so far
      if (rest === '0' && !m[1]) { buf = ''; return { count: 0, op: '0' }; }
      if (/^[hjklwbeWBE^$G]$/.test(rest)) { buf = ''; return { count, op: rest }; }
      if (rest === 'g') return null;
      if (rest === 'gg') { buf = ''; return { count, op: 'gg' }; }
      if (/^[fFtT]$/.test(rest)) return null;
      if (/^[fFtT].$/.test(rest)) { buf = ''; return { count, op: rest[0], arg: rest[1] }; }
      if (rest === ';' || rest === ',') { buf = ''; return { count, op: rest }; }
      buf = '';
      return { invalid: true };
    },
  };
}

// allow: string of ops usable in a level, e.g. 'hjkl#' ('#' = counts, 'g' = gg).
export function allowed(allow, cmd) {
  if (cmd.count && !allow.includes('#') && cmd.op !== 'G') return false;
  const op = cmd.op === 'gg' ? 'g' : cmd.op;
  return allow.includes(op);
}

// Dijkstra over (pos, mask) with keystroke cost; returns minimum keystrokes to collect all gems.
export function solvePar(lv, allow) {
  const full = (1 << lv.gems.length) - 1;
  let cmds = [];
  for (const op of 'hjklwbeWBE') {
    cmds.push([{ op }, 1]);
    for (let n = 2; n <= 40; n++) cmds.push([{ op, count: n }, String(n).length + 1]);
  }
  for (const op of ['0', '^', '$', 'G']) cmds.push([{ op }, 1]);
  cmds.push([{ op: 'gg' }, 2]);
  for (let n = 1; n <= Math.min(9, lv.grid.length); n++) cmds.push([{ op: 'G', count: n }, 2]);
  const chars = [...new Set(lv.grid.flat().filter(ch => ch !== ' ' && ch !== '#'))];
  for (const op of 'fFtT') for (const arg of chars) cmds.push([{ op, arg }, 2]);
  if (allow) cmds = cmds.filter(([c]) => allowed(allow, c));
  const key = (p, m) => `${p[0]},${p[1]},${m}`;
  const dist = new Map();
  let frontier = [[0, lv.start, collect(lv, 0, lv.start)]];
  dist.set(key(lv.start, frontier[0][2]), 0);
  // bucket queue: costs are small integers
  const buckets = [[...frontier]];
  for (let d = 0; d < buckets.length; d++) {
    for (const [cost, p, m] of buckets[d] || []) {
      if (dist.get(key(p, m)) !== cost) continue;
      if (m === full) return cost;
      for (const [cmd, k] of cmds) {
        const q = move(lv, m, p, cmd);
        if (!q) continue;
        const m2 = collect(lv, m, q), kk = key(q, m2), nc = cost + k;
        if (dist.has(kk) && dist.get(kk) <= nc) continue;
        dist.set(kk, nc);
        (buckets[nc] ||= []).push([nc, q, m2]);
      }
    }
  }
  return Infinity;
}
