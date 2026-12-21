import { parseLevel, move, collect, createParser, allowed, charAt } from './engine.js';
import { LEVELS } from './levels.js';
import { findFile, hrefOf, hashIndex } from './files.js';
import { sfx, playMove, playGem, playBump, playUndo, playClear, playEnding } from './sfx.js';

const $ = id => document.getElementById(id);
const parser = createParser();
// localStorage may be missing (sandboxed frames); the game still works without saving.
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: k => { try { localStorage.removeItem(k); } catch {} } };
let idx = hashIndex('stage') ?? Number(store.get('hjkl.level') || 0);
sfx.on = store.get('hjkl.sound') !== 'off';
let lv, pos, mask, keys, history, lastFind, cleared, cmdline = null, flash = false;

const best = () => JSON.parse(store.get('hjkl.best') || '{}');
const stars = (k, par) => (k <= par ? 3 : k <= Math.ceil(par * 1.5) ? 2 : 1);

function load(i) {
  idx = Math.max(0, Math.min(LEVELS.length - 1, i));
  store.set('hjkl.level', idx);
  window.history.replaceState(null, '', `#stage${idx + 1}`);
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
  $('hint').className = '';
  $('hint').textContent = `Stage ${idx + 1}/${LEVELS.length}: ${L.hint}`;
  $('buf').innerHTML = lv.grid.map((row, r) => {
    const cells = row.map((_, c) => {
      const ch = charAt(lv, mask, r, c);
      const cl = [ch === '#' ? 'w' : ch === '*' ? 'g' : '', r === pos[0] && c === pos[1] ? 'c' + (flash ? ' flash' : '') : '', rippling && ch !== ' ' ? 'wave' : ''].join(' ').trim();
      // clear effect: a ripple spreading out from the cursor
      const delay = rippling ? ` style="animation-delay:${(Math.abs(r - pos[0]) + Math.abs(c - pos[1])) * 25}ms"` : '';
      return cl ? `<span class="${cl}"${delay}>${esc(ch)}</span>` : esc(ch);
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
  if (/^(q|q!|wq|x|qa|qa!|wqa)$/.test(name)) return quit();
  if (name === 'r' || name === 'e!') return load(idx);
  if (name === 'n') return load(idx + 1);
  if (name === 'N' || name === 'prev') return load(idx - 1);
  if (name === 'e' && arg === '.') { location.href = 'ex.html'; return; }
  const f = name === 'e' && findFile(arg);
  if (f) { if (f.page === './') return load(f.i); location.href = hrefOf(f); return; }
  if (name === 'e' && /^\d+$/.test(arg || '')) return load(Number(arg) - 1);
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

const allCleared = () => LEVELS.every((_, i) => best()[i]);

function win() {
  cleared = true; rippling = true;
  setTimeout(() => { rippling = false; }, 0); // animate only the render right after clearing
  playClear();
  const par = LEVELS[idx].par, s = stars(keys, par);
  const b = best();
  if (!b[idx] || keys < b[idx]) { b[idx] = keys; store.set('hjkl.best', JSON.stringify(b)); }
  const result = `${keys} keys (par ${par})  ${'★'.repeat(s)}${'☆'.repeat(3 - s)}`;
  const next = allCleared() ? '全ステージ制覇! ついに :q できるようになった' : idx === LEVELS.length - 1 ? ':e で残りのステージへ' : 'Enter で次へ / :r で再挑戦';
  // vim-style save: the command line types ":w" by itself, then reports "written"
  const file = `"stage${idx + 1}.txt" ${lv.grid.length}L written`;
  msg(':', 'ok');
  setTimeout(() => cleared && msg(':w', 'ok'), 180);
  setTimeout(() => cleared && msg(`${file} — ${result}   ${next}`, 'ok'), 450);
  if (allCleared()) setTimeout(() => { if (!cleared) return; const h = $('hint'); h.textContent = '全ステージ制覇! ついに :q で vim を脱出できる'; h.className = 'victory'; }, 450);
}

function quit() {
  if (!allCleared()) {
    const left = LEVELS.length - Object.keys(best()).length;
    msg(`E37: まだ抜け出せない (あと ${left} ステージ)  — 全部クリアするまで :q はできません`, 'err');
    return bump();
  }
  ending();
}

function ending() {
  playEnding();
  const b = best();
  const total = LEVELS.reduce((n, _, i) => n + b[i], 0), par = LEVELS.reduce((n, L) => n + L.par, 0);
  const starSum = LEVELS.reduce((n, L, i) => n + stars(b[i], L.par), 0);
  // escaped: forget progress so the next run starts from stage 1 (the sound setting stays)
  store.del('hjkl.best'); store.del('hjkl.level');
  const lines = [
    ['you@vim:~$ vim stage*.txt', 'dim'],
    [`${LEVELS.length} files edited`, 'dim'],
    ['', ''],
    ['you@vim:~$ echo $?', ''],
    ['0', ''],
    ['', ''],
    ['You escaped vim.', 'big'],
    ['', ''],
    [`total keys  ${total}  (par ${par})`, ''],
    [`stars       ${'★'.repeat(starSum)}${'☆'.repeat(LEVELS.length * 3 - starSum)}  ${starSum}/${LEVELS.length * 3}`, 'g'],
    ['', ''],
    ['記録はリセットされました。Enter: もう一度 vim に閉じ込められる', 'dim'],
  ];
  const term = $('term');
  term.classList.add('closing');
  $('hint').textContent = ''; $('help').hidden = true;
  setTimeout(() => {
    term.classList.remove('closing');
    term.classList.add('shell');
    term.innerHTML = '<pre id="shell"></pre>';
    let i = 0;
    const tick = () => {
      if (i >= lines.length) { ended = true; return; }
      const [t, c] = lines[i++];
      $('shell').insertAdjacentHTML('beforeend', `<div class="${c}">${esc(t) || '&nbsp;'}</div>`);
      setTimeout(tick, t.startsWith('you@') ? 450 : 160);
    };
    tick();
  }, 700);
}
let ended = false, rippling = false;

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (ended) { if (k === 'Enter') { ended = false; $('help').hidden = false; window.history.replaceState(null, '', '#stage1'); location.reload(); } return; }
  if ($('term').classList.contains('shell') || $('term').classList.contains('closing')) return;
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
