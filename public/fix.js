import { createEditor } from './editor.js';
import { FIXES } from './fixes.js';
import { findFile, hrefOf, hashIndex } from './files.js';
import { judge, same } from './judge.js';
import { sfx, playMove, playBump, playClear } from './sfx.js';

const $ = id => document.getElementById(id);
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
sfx.on = store.get('hjkl.sound') !== 'off';
const best = () => JSON.parse(store.get('fix.best') || '{}');
const stars = (k, par) => (k <= par ? 3 : k <= Math.ceil(par * 1.5) ? 2 : 1);
const esc = s => s.replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));

let idx = hashIndex('fix') ?? Number(store.get('fix.level') || 0), ed, cleared, cmdline = null, flash = false, running = false, checked = null;

function load(i) {
  idx = Math.max(0, Math.min(FIXES.length - 1, i || 0));
  store.set('fix.level', idx);
  history.replaceState(null, '', `#fix${idx + 1}`);
  ed = createEditor(FIXES[idx].code);
  cleared = false; cmdline = null;
  msg(`"fix${idx + 1}.js" ${ed.lines.length}L — ${FIXES[idx].name}`);
  render();
  check(false);
}

function msg(text, kind = '') { $('cmd').textContent = text; $('cmd').className = kind; }
function out(text, kind = '') { $('out').textContent = text; $('out').className = kind; }

function render() {
  const F = FIXES[idx];
  $('hint').textContent = `問題 ${idx + 1}/${FIXES.length}: ${F.hint}`;
  $('buf').innerHTML = ed.lines.map((line, r) => {
    const chars = [...line, ' '];
    const cells = chars.map((ch, c) => (r === ed.r && c === ed.c
      ? `<span class="c${ed.mode === 'insert' ? ' ins' : ''}${flash ? ' flash' : ''}">${esc(ch)}</span>`
      : c < line.length ? esc(ch) : '')).join('');
    return `<span class="ln${r === ed.r ? ' cur' : ''}">${r + 1}</span>${cells}`;
  }).join('\n');
  const b = best()[idx];
  $('info').textContent = ` keys ${ed.keys} / par ${F.par}${b ? `   best ${b}` : ''}   ${ed.pending}`;
  $('ruler').textContent = `${ed.r + 1},${ed.c + 1}`;
  $('mode').textContent = cmdline !== null ? 'COMMAND' : ed.mode === 'insert' ? 'INSERT' : 'NORMAL';
  $('mode').className = ed.mode === 'insert' && cmdline === null ? 'insert' : '';
  if (cmdline !== null) msg(':' + cmdline);
}

function bump() { playBump(); flash = true; render(); setTimeout(() => { flash = false; render(); }, 120); }

// Runs the test. write=true is :w (can clear the puzzle); false just shows the current error as the clue.
async function check(write) {
  if (running && !write) return;
  running = true;
  const F = FIXES[idx], code = ed.text();
  checked = code;
  const res = await judge(code, F.test);
  running = false;
  if (code !== ed.text() && !write) return check(false); // edited meanwhile: show the clue for the newest text
  const shown = v => (v === undefined ? 'undefined' : JSON.stringify(v));
  if (res.ok && same(res.value, F.expect)) {
    if (!write) return out(`${F.test} → ${shown(res.value)}`, 'ok');
    out(`✓ ${F.test} → ${shown(res.value)}`, 'ok');
    return win();
  }
  out(res.ok ? `✗ ${F.test} → ${shown(res.value)}（期待値 ${shown(F.expect)}）` : `✗ ${res.error}`, 'err');
  if (write) { msg(`"fix${idx + 1}.js" written — テスト失敗`, 'err'); playBump(); }
}

function win() {
  cleared = true;
  playClear();
  const F = FIXES[idx], s = stars(ed.keys, F.par);
  const b = best();
  if (!b[idx] || ed.keys < b[idx]) { b[idx] = ed.keys; store.set('fix.best', JSON.stringify(b)); }
  const last = idx === FIXES.length - 1;
  msg(`"fix${idx + 1}.js" written — ${ed.keys} keys (par ${F.par})  ${'★'.repeat(s)}${'☆'.repeat(3 - s)}   ${last ? '全問クリア! :e . でファイル一覧へ' : 'Enter で次へ / :r で再挑戦'}`, 'ok');
  render();
}

function runCommand(c) {
  const [name, arg] = c.trim().split(/\s+/);
  if (/^(w|wq|x|up)$/.test(name)) return check(true);
  if (/^q!?$/.test(name) || (name === 'e' && arg === '.')) { location.href = 'ex.html'; return; }
  const f = name === 'e' && findFile(arg);
  if (f) { if (f.page === 'fix.html') return load(f.i); location.href = hrefOf(f); return; }
  if (name === 'r' || name === 'e!') return load(idx);
  if (name === 'n') return load(idx + 1);
  if (name === 'N') return load(idx - 1);
  if (name === 'e' && /^\d+$/.test(arg || '')) return load(Number(arg) - 1);
  msg(`E492: Not an editor command: ${c}`, 'err');
}

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (k.length > 1 && !['Escape', 'Enter', 'Backspace', 'Tab'].includes(k)) return;
  e.preventDefault();
  if (cmdline !== null) {
    if (k === 'Escape') { cmdline = null; msg(''); }
    else if (k === 'Enter') { const c = cmdline; cmdline = null; msg(''); runCommand(c); }
    else if (k === 'Backspace') { if (cmdline === '') { cmdline = null; msg(''); } else cmdline = cmdline.slice(0, -1); }
    else if (k.length === 1) cmdline += k;
    return render();
  }
  if (cleared) {
    if (k === 'Enter') load(idx + 1);
    else if (k === ':') { cmdline = ''; render(); }
    return;
  }
  if (ed.mode === 'normal' && k === ':' && !ed.pending) { cmdline = ''; return render(); }
  if (ed.mode === 'normal' && (k === 'Enter' || k === 'Backspace' || k === 'Tab')) return;
  const res = ed.feed(k);
  if (res === 'bad') return bump();
  if (res === 'ok' && ed.mode === 'normal') { msg(''); if (ed.text() !== checked) check(false); }
  if (res === 'ok') playMove(1);
  render();
});

load(idx);
