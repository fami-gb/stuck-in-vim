// "Fix the code" puzzles. Clear = `test` evaluates to `expect` after :w.
// solution is one known answer (keys as typeKeys reads them); par = its key count. editor.test.mjs checks both.
export const FIXES = [
  {
    name: 'typo',
    hint: 'cw で単語を書き換え（cw → 文字を打つ → Esc）。直したら :w で実行',
    code: `function add(a, b) {
  retrun a + b;
}`,
    test: 'add(2, 3)', expect: 5,
    solution: 'jwcwreturn<Esc>',
  },
  {
    name: 'extra',
    hint: 'x でカーソル上の1文字を消す',
    code: `const nums = [1, 2, 3]];
function sum() {
  return nums.reduce((a, b) => a + b, 0);
}`,
    test: 'sum()', expect: 6,
    solution: 'f]x',
  },
  {
    name: 'operator',
    hint: 'エラーは出ないのに答えが違う… r{文字} で1文字置き換え',
    code: `function area(w, h) {
  return w + h;
}`,
    test: 'area(3, 4)', expect: 12,
    solution: 'jf+r*',
  },
  {
    name: 'order',
    hint: 'dd で行を切り取り、p で下に貼り付け',
    code: `function total(items) {
  let sum = 0;
  return sum;
  for (const x of items) sum += x;
}`,
    test: 'total([1, 2, 3])', expect: 6,
    solution: 'jjddp',
  },
  {
    name: 'paren',
    hint: 'a でカーソルの後ろに文字を入れる（Esc で戻る）',
    code: `function isPositive(n) {
  if (n > 0 {
    return true;
  }
  return false;
}`,
    test: '[isPositive(5), isPositive(-1)]', expect: [true, false],
    solution: 'jf0a)<Esc>',
  },
  {
    name: 'repeat',
    hint: '同じ直しは . で繰り返せる。; は直前の f をもう一度',
    code: `function greet(name) {
  return "Hi " + nmae + ", bye " + nmae;
}`,
    test: 'greet("Ada")', expect: 'Hi Ada, bye Ada',
    solution: 'jfmbcwname<Esc>;b.',
  },
  {
    name: 'inside',
    hint: 'ci( で括弧の中身だけ書き換え。ci" ciw も同じ仲間',
    code: `function max(list) {
  return Math.max(list.length, 0);
}`,
    test: 'max([3, 9, 2])', expect: 9,
    solution: 'jf(ci(...list<Esc>',
  },
].map(f => ({ ...f, par: f.solution.match(/<Esc>|<CR>|<BS>|./gs).length }));
