// A small vim-like text editor core for the "fix the code" mode. No DOM, so node tests can drive it.
// Supports: counts, hjkl w b e W B E 0 ^ $ gg G f F t T ; , | x X r s S C D J p P u . i a I A o O
//           operators d c y with any motion above, doubled (dd cc yy) and text objects (iw aw i" i' i( i{ i[ ...).

const kw = ch => /[A-Za-z0-9_]/.test(ch);
const blank = ch => ch === undefined || ch === ' ' || ch === '\t' || ch === '\n';
const cls = (ch, big) => (blank(ch) ? 0 : big || kw(ch) ? 1 : 2);
const PAIRS = { '(': '()', ')': '()', b: '()', '{': '{}', '}': '{}', B: '{}', '[': '[]', ']': '[]', '<': '<>', '>': '<>' };

export function createEditor(text) {
  const ed = {
    lines: text.split('\n'),
    r: 0, c: 0,
    mode: 'normal',
    pending: '',
    reg: { text: '', linewise: false },
    keys: 0,
  };
  const undo = [];
  let lastFind = null, lastChange = [], rec = [], recording = false, replaying = false, insertSnap = null;

  const T = () => ed.lines.join('\n');
  const idx = (r, c) => { let i = 0; for (let k = 0; k < r; k++) i += ed.lines[k].length + 1; return i + c; };
  const pos = i => { let r = 0; while (r < ed.lines.length - 1 && i > ed.lines[r].length) { i -= ed.lines[r].length + 1; r++; } return [r, i]; };
  const setText = t => { ed.lines = t.split('\n'); };
  const clamp = () => {
    ed.r = Math.max(0, Math.min(ed.lines.length - 1, ed.r));
    const max = ed.mode === 'insert' ? ed.lines[ed.r].length : Math.max(0, ed.lines[ed.r].length - 1);
    ed.c = Math.max(0, Math.min(max, ed.c));
  };
  const snap = () => ({ lines: ed.lines.slice(), r: ed.r, c: ed.c });
  const firstNonBlank = r => { const m = ed.lines[r].match(/^\s*/)[0].length; return Math.min(m, Math.max(0, ed.lines[r].length - 1)); };

  // ---- motions: return {i (linear index), linewise, inclusive} or null
  function wordMove(i, kind, big, n) {
    const t = T(), L = t.length;
    for (let k = 0; k < n; k++) {
      if (kind === 'w') {
        const k0 = cls(t[i], big);
        if (k0) while (i < L && cls(t[i], big) === k0) i++;
        while (i < L && blank(t[i])) i++;
        if (i >= L) i = L; // past the end: callers clamp
      } else if (kind === 'e') {
        i++;
        while (i < L && blank(t[i])) i++;
        const k0 = cls(t[i], big);
        while (i + 1 < L && cls(t[i + 1], big) === k0) i++;
        if (i >= L) i = L - 1;
      } else {
        i--;
        while (i > 0 && blank(t[i])) i--;
        const k0 = cls(t[i], big);
        while (i > 0 && cls(t[i - 1], big) === k0) i--;
        if (i < 0) i = 0;
      }
    }
    return i;
  }

  function motion(m, n, explicit) {
    const { op, arg } = m;
    const line = ed.lines[ed.r];
    const here = idx(ed.r, ed.c);
    const at = (r, c) => ({ i: idx(r, c) });
    if (op === 'h') return at(ed.r, Math.max(0, ed.c - n));
    if (op === 'l') return at(ed.r, Math.min(Math.max(0, line.length - (opPending ? 0 : 1)), ed.c + n));
    if (op === 'j' || op === 'k') {
      const r = Math.max(0, Math.min(ed.lines.length - 1, ed.r + (op === 'j' ? n : -n)));
      if (r === ed.r) return null;
      return { i: idx(r, Math.min(ed.c, Math.max(0, ed.lines[r].length - 1))), linewise: true, row: r };
    }
    if ('wbeWBE'.includes(op)) return { i: wordMove(here, op.toLowerCase(), op === op.toUpperCase(), n), inclusive: op.toLowerCase() === 'e' };
    if (op === '0') return at(ed.r, 0);
    if (op === '^') return at(ed.r, firstNonBlank(ed.r));
    if (op === '$') return { i: idx(ed.r, Math.max(0, line.length - 1)), inclusive: true };
    if (op === '|') return at(ed.r, Math.min(n - 1, Math.max(0, line.length - 1)));
    if (op === 'gg' || op === 'G') {
      const r = explicit ? Math.min(n, ed.lines.length) - 1 : op === 'gg' ? 0 : ed.lines.length - 1;
      return { i: idx(r, firstNonBlank(r)), linewise: true, row: r };
    }
    if ('fFtT;,'.includes(op)) {
      let f = op === ';' ? lastFind : op === ',' ? lastFind && { op: { f: 'F', F: 'f', t: 'T', T: 't' }[lastFind.op], arg: lastFind.arg } : { op, arg };
      if (!f) return null;
      if (op !== ';' && op !== ',') lastFind = f;
      const dir = f.op === 'f' || f.op === 't' ? 1 : -1;
      let c = ed.c;
      for (let k = 0; k < n; k++) {
        // ; after t must skip the char right next to the cursor, like vim
        let j = c + dir + ((op === ';' || op === ',') && (f.op === 't' || f.op === 'T') && line[c + dir * 2] === f.arg && k === 0 ? dir : 0);
        while (j >= 0 && j < line.length && line[j] !== f.arg) j += dir;
        if (j < 0 || j >= line.length) return null;
        c = j;
      }
      if (f.op === 't') c--;
      if (f.op === 'T') c++;
      return { i: idx(ed.r, c), inclusive: dir === 1 };
    }
    return null;
  }

  function textObject(kind, ch) {
    const t = T(), here = idx(ed.r, ed.c);
    if (ch === 'w' || ch === 'W') {
      const big = ch === 'W', k0 = cls(t[here], big);
      const sameRun = j => t[j] !== '\n' && cls(t[j], big) === k0 && !(k0 === 0 && t[j] === '\n');
      let s = here, e = here + 1;
      while (s > 0 && sameRun(s - 1)) s--;
      while (e < t.length && sameRun(e)) e++;
      if (kind === 'a') { if (e < t.length && t[e] === ' ') while (e < t.length && t[e] === ' ') e++; else while (s > 0 && t[s - 1] === ' ') s--; }
      return [s, e];
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const ls = idx(ed.r, 0), line = ed.lines[ed.r], c = ed.c;
      const qs = [...line].map((x, k) => (x === ch ? k : -1)).filter(k => k >= 0);
      let a = -1, b = -1;
      for (let k = 0; k + 1 < qs.length; k += 2) if (qs[k] <= c && c <= qs[k + 1] || qs[k] > c) { a = qs[k]; b = qs[k + 1]; break; }
      if (a < 0) return null;
      return kind === 'i' ? [ls + a + 1, ls + b] : [ls + a, ls + b + 1];
    }
    const pair = PAIRS[ch];
    if (!pair) return null;
    const [o, cl] = pair;
    let depth = 0, s = -1;
    for (let j = t[here] === cl ? here - 1 : here; j >= 0; j--) {
      if (t[j] === cl) depth++;
      else if (t[j] === o) { if (depth === 0) { s = j; break; } depth--; }
    }
    if (s < 0) return null;
    depth = 0;
    let e = -1;
    for (let j = s + 1; j < t.length; j++) {
      if (t[j] === o) depth++;
      else if (t[j] === cl) { if (depth === 0) { e = j; break; } depth--; }
    }
    if (e < 0) return null;
    return kind === 'i' ? [s + 1, e] : [s, e + 1];
  }

  // ---- edits on the linear text
  function deleteRange(s, e, linewise, yankOnly) {
    if (linewise) {
      const [r1] = pos(s), [r2] = pos(e);
      const a = Math.min(r1, r2), b = Math.max(r1, r2);
      ed.reg = { text: ed.lines.slice(a, b + 1).join('\n'), linewise: true };
      if (yankOnly) { ed.r = a; return; }
      ed.lines.splice(a, b - a + 1);
      if (!ed.lines.length) ed.lines = [''];
      ed.r = a; ed.c = 0; clamp(); ed.c = firstNonBlank(ed.r);
      return;
    }
    const t = T();
    ed.reg = { text: t.slice(s, e), linewise: false };
    if (!yankOnly) setText(t.slice(0, s) + t.slice(e));
    [ed.r, ed.c] = pos(s);
  }

  function insertAt(i, str) { const t = T(); setText(t.slice(0, i) + str + t.slice(i)); }

  function enterInsert() { ed.mode = 'insert'; clamp(); }

  let opPending = false;
  function applyOperator(opc, count, m) {
    const n = count || 1;
    let s, e, linewise = false;
    opPending = true;
    if (m.obj) {
      const range = textObject(m.kind, m.ch);
      opPending = false;
      if (!range) return false;
      [s, e] = range;
    } else if (m.op === opc) {
      s = idx(ed.r, 0); e = idx(Math.min(ed.lines.length - 1, ed.r + n - 1), 0); linewise = true;
    } else {
      let mm = m;
      // cw on a word acts like ce (vim's special case)
      if (opc === 'c' && (m.op === 'w' || m.op === 'W') && !blank(ed.lines[ed.r][ed.c])) mm = { op: m.op === 'w' ? 'e' : 'E' };
      const res = motion(mm, n * (m.count || 1), !!m.count);
      opPending = false;
      if (!res) return false;
      const here = idx(ed.r, ed.c);
      linewise = !!res.linewise;
      s = Math.min(here, res.i); e = Math.max(here, res.i) + (res.inclusive ? 1 : 0);
      // dw on the last word of a line stops at the end of that line
      if ((m.op === 'w' || m.op === 'W') && !linewise) {
        const lineEnd = idx(ed.r, ed.lines[ed.r].length);
        if (e > lineEnd && s < lineEnd) e = lineEnd;
      }
      if (linewise) e = res.i;
    }
    opPending = false;
    if (opc === 'y') { deleteRange(s, linewise ? e : e, linewise, true); if (!linewise) [ed.r, ed.c] = pos(s); clamp(); return true; }
    if (opc === 'c' && linewise) {
      const [a] = pos(Math.min(s, e)), [b] = pos(Math.max(s, e));
      ed.reg = { text: ed.lines.slice(a, b + 1).join('\n'), linewise: true };
      const indent = ed.lines[a].match(/^\s*/)[0];
      ed.lines.splice(a, b - a + 1, indent);
      ed.r = a; ed.c = indent.length; enterInsert();
      return true;
    }
    deleteRange(s, e, linewise, false);
    if (opc === 'c') { enterInsert(); [ed.r, ed.c] = pos(s); }
    else clamp();
    return true;
  }

  function put(before, n) {
    const { text: t, linewise } = ed.reg;
    if (!t) return false;
    if (linewise) {
      const rows = Array(n).fill(t).join('\n').split('\n');
      const at = before ? ed.r : ed.r + 1;
      ed.lines.splice(at, 0, ...rows);
      ed.r = at; ed.c = firstNonBlank(at);
      return true;
    }
    const i = idx(ed.r, before || !ed.lines[ed.r].length ? ed.c : ed.c + 1);
    const str = t.repeat(n);
    insertAt(i, str);
    [ed.r, ed.c] = pos(i + str.length - 1);
    clamp();
    return true;
  }

  // ---- command parser
  const MOTION = /^(?:gg|[hjklwbeWBE0^$G|;,]|[fFtT].)$/;
  function parse(p) {
    const m = p.match(/^([1-9]\d*)?(.*)$/s);
    const count = m[1] ? Number(m[1]) : 0, rest = m[2];
    if (rest === '') return 'wait';
    if (rest === '0' && !count) return { kind: 'motion', count, m: { op: '0' } };
    if (/^[xXDCsSJpPuiIaAoO.~]$/.test(rest)) return { kind: 'cmd', count, cmd: rest };
    if (rest === 'r') return 'wait';
    if (/^r.$/s.test(rest)) return { kind: 'cmd', count, cmd: 'r', arg: rest[1] };
    if (rest === 'g' || /^[fFtT]$/.test(rest)) return 'wait';
    if (MOTION.test(rest)) return { kind: 'motion', count, m: { op: rest.length === 2 && rest !== 'gg' ? rest[0] : rest, arg: rest.length === 2 && rest !== 'gg' ? rest[1] : undefined } };
    if (/^[dcy]/.test(rest)) {
      const opc = rest[0];
      const m2 = rest.slice(1).match(/^([1-9]\d*)?(.*)$/s);
      const c2 = m2[1] ? Number(m2[1]) : 0, r2 = m2[2];
      if (r2 === '' || r2 === 'g' || r2 === 'i' || r2 === 'a' || /^[fFtT]$/.test(r2)) return 'wait';
      if (r2 === opc) return { kind: 'op', opc, count, m: { op: opc, count: c2 } };
      if (/^[ia][wW"'`()b{}B[\]<>]$/.test(r2)) return { kind: 'op', opc, count, m: { obj: true, kind: r2[0], ch: r2[1] } };
      if (r2 === '0' && !c2) return { kind: 'op', opc, count, m: { op: '0' } };
      if (MOTION.test(r2)) return { kind: 'op', opc, count, m: { op: r2.length === 2 && r2 !== 'gg' ? r2[0] : r2, arg: r2.length === 2 && r2 !== 'gg' ? r2[1] : undefined, count: c2 } };
      return 'bad';
    }
    return 'bad';
  }

  // returns 'ok' | 'bad' | 'wait'
  function run(cmd) {
    const n = cmd.count || 1;
    if (cmd.kind === 'motion') {
      const res = motion(cmd.m, n, !!cmd.count);
      if (!res) return 'bad';
      if (res.row !== undefined) { ed.r = res.row; ed.c = cmd.m.op === 'j' || cmd.m.op === 'k' ? ed.c : firstNonBlank(res.row); }
      else [ed.r, ed.c] = pos(res.i);
      clamp();
      return 'ok';
    }
    if (cmd.kind === 'op') return applyOperator(cmd.opc, cmd.count, cmd.m) ? 'ok' : 'bad';
    const line = ed.lines[ed.r];
    switch (cmd.cmd) {
      case 'x': case 'X': {
        if (!line.length) return 'bad';
        const s = cmd.cmd === 'x' ? ed.c : Math.max(0, ed.c - n);
        const e = cmd.cmd === 'x' ? Math.min(line.length, ed.c + n) : ed.c;
        if (s === e) return 'bad';
        deleteRange(idx(ed.r, s), idx(ed.r, e)); clamp(); return 'ok';
      }
      case 'r': {
        if (ed.c + n > line.length) return 'bad';
        ed.lines[ed.r] = line.slice(0, ed.c) + cmd.arg.repeat(n) + line.slice(ed.c + n);
        ed.c += n - 1; return 'ok';
      }
      case '~': {
        const seg = line.slice(ed.c, ed.c + n);
        ed.lines[ed.r] = line.slice(0, ed.c) + [...seg].map(x => (x === x.toUpperCase() ? x.toLowerCase() : x.toUpperCase())).join('') + line.slice(ed.c + n);
        ed.c += seg.length; clamp(); return 'ok';
      }
      case 's': deleteRange(idx(ed.r, ed.c), idx(ed.r, Math.min(line.length, ed.c + n))); enterInsert(); return 'ok';
      case 'S': return applyOperator('c', n, { op: 'c' }) ? 'ok' : 'bad';
      case 'D': case 'C': {
        deleteRange(idx(ed.r, ed.c), idx(ed.r, line.length));
        if (cmd.cmd === 'C') enterInsert(); else clamp();
        return 'ok';
      }
      case 'J': {
        if (ed.r + 1 >= ed.lines.length) return 'bad';
        const next = ed.lines[ed.r + 1].trimStart();
        const sep = line.length && next.length && !line.endsWith(' ') && next[0] !== ')' ? ' ' : '';
        ed.c = line.length;
        ed.lines.splice(ed.r, 2, line + sep + next);
        clamp(); return 'ok';
      }
      case 'p': case 'P': return put(cmd.cmd === 'P', n) ? 'ok' : 'bad';
      case 'i': enterInsert(); return 'ok';
      case 'a': ed.mode = 'insert'; ed.c = Math.min(line.length, ed.c + 1); return 'ok';
      case 'I': ed.c = line.match(/^\s*/)[0].length; enterInsert(); return 'ok';
      case 'A': ed.mode = 'insert'; ed.c = line.length; return 'ok';
      case 'o': case 'O': {
        const indent = line.match(/^\s*/)[0];
        const at = cmd.cmd === 'o' ? ed.r + 1 : ed.r;
        ed.lines.splice(at, 0, indent);
        ed.r = at; ed.c = indent.length; enterInsert(); return 'ok';
      }
      case 'u': {
        if (!undo.length) return 'bad';
        const s = undo.pop();
        ed.lines = s.lines; ed.r = s.r; ed.c = s.c; clamp();
        return 'ok';
      }
      case '.': {
        if (!lastChange.length) return 'bad';
        replaying = true;
        for (const k of lastChange) feed(k, true);
        replaying = false;
        return 'ok';
      }
    }
    return 'bad';
  }

  function feedInsert(key) {
    const line = ed.lines[ed.r];
    if (key === 'Escape') {
      ed.mode = 'normal'; ed.c--; clamp();
      if (insertSnap && T() !== insertSnap.text) undo.push(insertSnap.s);
      insertSnap = null;
      if (recording && !replaying) { lastChange = rec; recording = false; }
      return 'ok';
    }
    if (key === 'Backspace') {
      if (ed.c > 0) { ed.lines[ed.r] = line.slice(0, ed.c - 1) + line.slice(ed.c); ed.c--; }
      else if (ed.r > 0) { const prev = ed.lines[ed.r - 1]; ed.lines.splice(ed.r - 1, 2, prev + line); ed.r--; ed.c = prev.length; }
      return 'ok';
    }
    if (key === 'Enter') {
      const indent = line.match(/^\s*/)[0];
      ed.lines.splice(ed.r, 1, line.slice(0, ed.c), indent + line.slice(ed.c).trimStart());
      ed.r++; ed.c = indent.length; return 'ok';
    }
    if (key === 'Tab') key = '  ';
    if (key.length > 2) return 'bad';
    ed.lines[ed.r] = line.slice(0, ed.c) + key + line.slice(ed.c);
    ed.c += key.length;
    return 'ok';
  }

  // Feed one key (KeyboardEvent.key). Returns 'ok', 'wait' or 'bad'.
  function feed(key, internal = false) {
    if (!internal) ed.keys++;
    if (ed.mode === 'insert') {
      if (recording) rec.push(key);
      return feedInsert(key);
    }
    if (key === 'Escape') { ed.pending = ''; return 'ok'; }
    if (key.length !== 1) return 'bad';
    if (!ed.pending && !replaying) rec = [];
    if (!replaying) rec.push(key);
    ed.pending += key;
    const cmd = parse(ed.pending);
    if (cmd === 'wait') return 'wait';
    ed.pending = '';
    if (cmd === 'bad') return 'bad';
    const before = snap(), text = T();
    const res = run(cmd);
    const isChange = cmd.kind === 'cmd' || cmd.kind === 'op' && cmd.opc !== 'y';
    if (res === 'ok' && cmd.cmd !== 'u' && cmd.cmd !== '.') {
      if (ed.mode === 'insert') {
        insertSnap = { s: before, text };
        if (!replaying) recording = true;
      } else if (T() !== text) {
        undo.push(before);
        if (isChange && !replaying) lastChange = rec;
      }
    }
    return res;
  }

  ed.feed = feed;
  ed.text = T;
  return ed;
}

// Feed a whole key string for tests: "<Esc>" is Escape, "<CR>" is Enter, "<BS>" is Backspace.
export function typeKeys(ed, s) {
  for (const k of s.match(/<Esc>|<CR>|<BS>|./gs)) ed.feed({ '<Esc>': 'Escape', '<CR>': 'Enter', '<BS>': 'Backspace' }[k] || k);
  return ed;
}
