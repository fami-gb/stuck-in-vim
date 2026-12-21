// Touch play: a key bar plus the phone's own keyboard, both fed to the pages' keydown handlers.
// Soft keyboards (Android) send keydown with key "Unidentified", which the handlers ignore,
// so typed text is read back from a hidden input and replayed as synthetic keydowns.
const press = key => document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

if (matchMedia('(pointer: coarse)').matches) {
  document.body.classList.add('touch');
  const input = Object.assign(document.createElement('input'), {
    id: 'kbd-input', type: 'text', value: ' ', autocomplete: 'off', spellcheck: false,
  });
  input.setAttribute('autocapitalize', 'off');
  input.setAttribute('autocorrect', 'off');
  input.setAttribute('aria-label', 'キーボード入力');
  // A leading space is kept as a sentinel so backspace on an "empty" field still fires.
  // Diffing against the last value also handles keyboards that compose words letter by letter.
  let last = ' ';
  const reset = () => { input.value = last = ' '; };
  input.addEventListener('input', e => {
    const v = input.value;
    let p = 0;
    while (p < last.length && p < v.length && last[p] === v[p]) p++;
    for (let i = p; i < last.length; i++) press('Backspace');
    for (const ch of v.slice(p)) press(ch === '\n' ? 'Enter' : ch);
    last = v;
    if (!e.isComposing) reset();
  });
  input.addEventListener('compositionend', () => setTimeout(reset));

  const bar = document.createElement('div');
  bar.id = 'touchbar';
  const rows = [
    [['Esc', 'Escape'], [':'], ['⌫', 'Backspace'], ['⏎', 'Enter'], ['⇧', 'shift'], ['⌨', 'kbd']],
    [['h'], ['j'], ['k'], ['l'], ['w'], ['b']],
    [['e'], ['f'], ['t'], [';'], [','], ['.']],
    [['g'], ['x'], ['i'], ['u'], ['$'], ['␣', ' ']],
    '1234567890'.split('').map(d => [d]),
  ];
  let shift = false;
  const letters = [];
  const setShift = on => {
    shift = on;
    shiftBtn.classList.toggle('on', on);
    for (const b of letters) b.textContent = on ? b.dataset.key.toUpperCase() : b.dataset.key;
  };
  let shiftBtn;
  for (const row of rows) {
    const r = document.createElement('div');
    r.className = 'row';
    r.style.gridTemplateColumns = `repeat(${row.length}, 1fr)`;
    for (const [label, key = label] of row) {
      const b = document.createElement('button');
      b.textContent = label;
      b.dataset.key = key;
      if (key === 'kbd') { b.className = 'kb'; b.setAttribute('aria-label', 'キーボードを開く'); }
      if (key === 'shift') { shiftBtn = b; b.setAttribute('aria-label', '次の文字を大文字に'); }
      if (/^[a-z]$/.test(key)) letters.push(b);
      // pointerdown + preventDefault keeps focus (and the phone keyboard) where it is
      b.addEventListener('pointerdown', e => {
        e.preventDefault();
        if (key === 'kbd') { if (document.activeElement === input) input.blur(); else input.focus(); }
        else if (key === 'shift') setShift(!shift);
        else { press(shift && /^[a-z]$/.test(key) ? key.toUpperCase() : key); if (shift) setShift(false); }
      });
      r.append(b);
    }
    bar.append(r);
  }
  document.body.append(input, bar);
  document.getElementById('term').addEventListener('click', () => input.focus());
}
