import { parseLevel, move, collect, createParser, allowed, charAt } from './engine.js';
import { LEVELS } from './levels.js';
import { sfx, playMove, playGem, playBump, playUndo, playClear } from './sfx.js';

const $ = id => document.getElementById(id);
const parser = createParser();
// localStorage may be missing (sandboxed frames); the game still works without saving.
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
let idx = Number(store.get('hjkl.level') || 0);
sfx.on = store.get('hjkl.sound') !== 'off';
let lv, pos, mask, keys, history, lastFind, cleared, cmdline = null, flash = false;

const best = () => JSON.parse(store.get('hjkl.best') || '{}');
const stars = (k, par) => (k <= par ? 3 : k <= Math.ceil(par * 1.5) ? 2 : 1);

function load(i) {
  idx = Math.max(0, Math.min(LEVELS.length - 1, i));
  store.set('hjkl.level', idx);
  lv = parseLevel(LEVELS[idx].map);
  pos = lv.start; mask = collect(lv, 0, pos); keys = 0; history = []; lastFind = null; cleared = false;
  parser.reset();
  msg(`"stage${idx + 1}.txt" ${lv.grid.length}L — ${LEVELS[idx].name}`);
  render();
}

function msg(text, kind = '') { $('cmd').textContent = text; $('cmd').className = kind; }
const esc = s => s.replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));

function render() {
  const L = LEVELS[idx];
  $('hint').textContent = `Stage ${idx + 1}/${LEVELS.length}: ${L.hint}`;
  $('buf').innerHTML = lv.grid.map((row, r) => {
    const cells = row.map((_, c) => {
      const ch = charAt(lv, mask, r, c);
      const cl = [ch === '#' ? 'w' : ch === '*' ? 'g' : '', r === pos[0] && c === pos[1] ? 'c' + (flash ? ' flash' : '') : ''].join(' ').trim();
      return cl ? `<span class="${cl}">${esc(ch)}</span>` : esc(ch);
    }).join('');
    return `<span class="ln${r === pos[0] ? ' cur' : ''}">${r + 1}</span>${cells}`;
  }).join('\n');
  const got = lv.gems.filter((_, i) => mask & (1 << i)).length;
  const b = best()[idx];
  $('info').textContent = ` ★ ${got}/${lv.gems.length}   keys ${keys} / par ${L.par}${b ? `   best ${b}` : ''}   ${parser.pending}`;
  $('ruler').textContent = `${pos[0] + 1},${pos[1] + 1}`;
  $('mode').textContent = cmdline !== null ? 'COMMAND' : 'NORMAL';
  if (cmdline !== null) msg(':' + cmdline);
}

function bump() { playBump(); flash = true; render(); setTimeout(() => { flash = false; render(); }, 120); }

function runCommand(c) {
  const [name, arg] = c.trim().split(/\s+/);
  if (name === 'r' || name === 'q' || name === 'e!') return load(idx);
  if (name === 'n') return load(idx + 1);
  if (name === 'N' || name === 'prev') return load(idx - 1);
  if (name === 'e' && arg) return load(Number(arg) - 1);
  if (name === 'set' && (arg === 'sound' || arg === 'nosound')) {
    sfx.on = arg === 'sound';
    store.set('hjkl.sound', sfx.on ? 'on' : 'off');
    return msg(sfx.on ? '効果音 ON' : '効果音 OFF');
  }
  msg(`E492: Not an editor command: ${c}`, 'err');
}

function apply(cmd) {
  if (cmd.op === ';' || cmd.op === ',') {
    if (!lastFind) return bump();
    const rev = { f: 'F', F: 'f', t: 'T', T: 't' };
    cmd = { ...lastFind, count: cmd.count, op: cmd.op === ';' ? lastFind.op : rev[lastFind.op] };
  }
  if (!allowed(LEVELS[idx].allow, cmd)) {
    msg(`このステージでは ${cmd.count ? 'カウント' : cmd.op} はまだ使えません`, 'err');
    return bump();
  }
  if ('fFtT'.includes(cmd.op)) lastFind = { op: cmd.op, arg: cmd.arg };
  const q = move(lv, mask, pos, cmd);
  if (!q) return bump();
  history.push([pos, mask]);
  const before = mask;
  const dist = Math.abs(q[0] - pos[0]) + Math.abs(q[1] - pos[1]);
  pos = q; mask = collect(lv, mask, q);
  if (mask === (1 << lv.gems.length) - 1) win();
  else if (mask !== before) playGem(lv.gems.filter((_, i) => mask & (1 << i)).length);
  else playMove(dist);
  render();
}

function win() {
  cleared = true;
  playClear();
  const par = LEVELS[idx].par, s = stars(keys, par);
  const b = best();
  if (!b[idx] || keys < b[idx]) { b[idx] = keys; store.set('hjkl.best', JSON.stringify(b)); }
  const last = idx === LEVELS.length - 1;
  msg(`クリア! ${keys} keys (par ${par})  ${'★'.repeat(s)}${'☆'.repeat(3 - s)}   ${last ? '全ステージ制覇! :e 1 で最初から' : 'Enter で次へ / :r で再挑戦'}`, 'ok');
}

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (k.length > 1 && !['Escape', 'Enter', 'Backspace'].includes(k)) return;
  e.preventDefault();

  if (cmdline !== null) {
    if (k === 'Escape') { cmdline = null; msg(''); }
    else if (k === 'Enter') { const c = cmdline; cmdline = null; msg(''); runCommand(c); }
    else if (k === 'Backspace') { if (cmdline === '') { cmdline = null; msg(''); } else cmdline = cmdline.slice(0, -1); }
    else cmdline += k;
    return render();
  }
  if (cleared) {
    if (k === 'Enter') load(idx + 1);
    else if (k === ':') { cmdline = ''; render(); }
    return;
  }
  if (k === 'Escape') { parser.reset(); return render(); }
  if (k === ':' && !parser.pending) { cmdline = ''; return render(); }
  if (k === 'Enter' || k === 'Backspace') return;
  if (k === 'u' && !parser.pending) {
    if (!history.length) { msg('Already at oldest change'); return render(); }
    keys++; [pos, mask] = history.pop(); playUndo(); return render();
  }
  keys++;
  const cmd = parser.feed(k);
  if (!cmd) return render();
  if (cmd.invalid) { msg(''); return bump(); }
  msg('');
  apply(cmd);
});

load(idx);
