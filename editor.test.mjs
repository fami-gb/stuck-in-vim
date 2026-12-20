import assert from 'node:assert';
import { createEditor, typeKeys } from './public/editor.js';
const t = (text, keys, want, label = keys) => {
  const ed = typeKeys(createEditor(text), keys);
  assert.strictEqual(ed.text(), want, `${label}: got ${JSON.stringify(ed.text())}`);
  return ed;
};
t('hello world', 'x', 'ello world');
t('hello world', '3x', 'lo world');
t('hello world', 'dw', 'world');
t('hello world', 'wdw', 'hello ');
t('hello world', 'de', ' world');
t('hello world', 'd$', '');
t('hello world', 'wD', 'hello ');
t('hello world', 'cwbye<Esc>', 'bye world');
t('hello world', 'wciwthere<Esc>', 'hello there');
t('hello world', 'daw', 'world');
t('a\nb\nc', 'dd', 'b\nc');
t('a\nb\nc', 'jddp', 'a\nc\nb');
t('a\nb\nc', 'yyp', 'a\na\nb\nc');
t('a\nb\nc', 'd2j', '');
t('a\nb\nc', 'jdG', 'a');
t('f(a, b)', 'fadi(', 'f()');
t('say("hi there")', 'ci"bye<Esc>', 'say("bye")');
t('x = 1 - 2', '$Fr+'.replace('Fr+','F-r+'), 'x = 1 + 2');
t('abc', 'iX<Esc>', 'Xabc');
t('abc', 'aX<Esc>', 'aXbc');
t('abc', 'AX<Esc>', 'abcX');
t('  abc', 'oX<Esc>', '  abc\n  X');
t('abc', 'ix<Esc>u', 'abc');
t('abc def', 'dwu', 'abc def');
t('lenght lenght', 'cwlength<Esc>w.', 'length length');
t('a;b;c', 'f;x;.', 'abc');
t('one two', 'wdbx', 'wo');
t('a\nb', 'J', 'a b');
t('abc', 'i1<CR>2<Esc>', '1\n2abc');
t('foo(bar)', 'f(ci(x<Esc>', 'foo(x)');
t('x', 'xxx', '');
console.log('editor ok');

// every puzzle: broken as given, fixed by its solution, par matches
import { FIXES } from './public/fixes.js';
import { evaluate, same } from './public/judge.js';
const passes = (code, f) => { try { return same(evaluate(code, f.test), f.expect); } catch { return false; } };
for (const f of FIXES) {
  assert(!passes(f.code, f), `${f.name}: already passes before fixing`);
  const ed = typeKeys(createEditor(f.code), f.solution);
  assert(passes(ed.text(), f), `${f.name}: solution does not fix it:\n${ed.text()}`);
  assert.strictEqual(ed.mode, 'normal', f.name);
  console.log(`fix ${f.name} par ${f.par}`);
}
console.log('fixes ok');
