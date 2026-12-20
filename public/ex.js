import { FILES, hrefOf, findFile } from './files.js';

const $ = id => document.getElementById(id);
const esc = s => s.replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
const read = k => { try { return JSON.parse(localStorage.getItem(k) || '{}'); } catch { return {}; } };
const stars = (k, par) => (k <= par ? 3 : k <= Math.ceil(par * 1.5) ? 2 : 1);

// listing lines: headers are not selectable, files carry their entry
const lines = [{ t: '" stuck-in-vim/', cls: 'hd' }, { t: '../', cls: 'dir' }, { t: 'stages/', cls: 'dir' }];
for (const f of FILES) {
  if (f.name === 'fix1.js') lines.push({ t: 'fix/', cls: 'dir' });
  const best = read(f.store)[f.i];
  const s = best ? stars(best, f.par) : 0;
  lines.push({ t: `  ${f.name.padEnd(12)}${f.title.padEnd(10)}${best ? '★'.repeat(s) + '☆'.repeat(3 - s) : '---'}`, f });
}
const picks = lines.map((l, i) => (l.f ? i : -1)).filter(i => i >= 0);
// start on the first file not yet cleared
let cur = picks.find(i => !read(lines[i].f.store)[lines[i].f.i]) ?? picks[0];
let pending = '', cmdline = null;

function render() {
  $('buf').innerHTML = lines.map((l, i) => {
    const text = esc(l.t);
    const body = i === cur ? `<span class="c">${text}</span>` : l.cls ? `<span class="${l.cls}">${text}</span>` : text;
    return `<span class="ln${i === cur ? ' cur' : ''}">${i + 1}</span>${body}`;
  }).join('\n');
  const done = FILES.filter(f => read(f.store)[f.i]).length;
  $('info').textContent = ` ${done}/${FILES.length} files cleared   ${pending}`;
  $('ruler').textContent = `${cur + 1},1`;
  $('mode').textContent = cmdline !== null ? 'COMMAND' : 'NORMAL';
  $('cmd').textContent = cmdline !== null ? ':' + cmdline : $('cmd').textContent;
}
const open = f => { location.href = hrefOf(f); };
const step = d => { const k = picks.indexOf(cur); cur = picks[Math.max(0, Math.min(picks.length - 1, k + d))]; };

function runCommand(c) {
  const [name, arg] = c.trim().split(/\s+/);
  if (/^q!?$/.test(name)) { location.href = './'; return; }
  if (name === 'e' && arg === '.') { $('cmd').textContent = ''; return; }
  if (name === 'e' && findFile(arg)) return open(findFile(arg));
  $('cmd').textContent = name === 'e' ? `E: "${arg || ''}" というファイルはありません` : `E492: Not an editor command: ${c}`;
}

document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (k.length > 1 && !['Escape', 'Enter', 'Backspace'].includes(k)) return;
  e.preventDefault();
  if (cmdline !== null) {
    if (k === 'Escape') cmdline = null;
    else if (k === 'Enter') { const c = cmdline; cmdline = null; $('cmd').textContent = ''; runCommand(c); }
    else if (k === 'Backspace') cmdline = cmdline ? cmdline.slice(0, -1) : null;
    else cmdline += k;
    return render();
  }
  const count = Number(pending.match(/^\d*/)[0]) || 1;
  if (/^\d$/.test(k) && (pending || k !== '0')) { pending += k; return render(); }
  if (k === 'g' && !pending.endsWith('g')) { pending += 'g'; return render(); }
  const g = pending.endsWith('g');
  pending = '';
  if (k === ':') cmdline = '';
  else if (k === 'j') step(count);
  else if (k === 'k') step(-count);
  else if (k === 'g' && g) cur = picks[0];
  else if (k === 'G') cur = picks[picks.length - 1];
  else if (k === 'Enter' || k === 'l') return open(lines[cur].f);
  render();
});

render();
