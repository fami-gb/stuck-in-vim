import assert from 'node:assert';
import { parseLevel, move, solvePar, createParser } from './public/engine.js';
import { LEVELS } from './public/levels.js';
const lv = parseLevel(`
 #  #
@ ab cd`);
assert.deepStrictEqual(move(lv, 0, [1,0], {op:'w'}), [1,2]);
assert.deepStrictEqual(move(lv, 0, [1,2], {op:'e'}), [1,3]);
assert.deepStrictEqual(move(lv, 0, [1,5], {op:'b'}), [1,2]);
assert.deepStrictEqual(move(lv, 0, [1,0], {op:'f', arg:'c'}), [1,5]);
assert.deepStrictEqual(move(lv, 0, [1,0], {op:'t', arg:'c'}), [1,4]);
assert.deepStrictEqual(move(lv, 0, [1,0], {op:'l', count:9}), [1,6]);
assert.strictEqual(move(lv, 0, [1,1], {op:'k'}), null);
const p = createParser();
assert.strictEqual(p.feed('1'), null); assert.strictEqual(p.feed('2'), null);
assert.deepStrictEqual(p.feed('j'), {count:12, op:'j'});
assert.deepStrictEqual(p.feed('0'), {count:0, op:'0'});
p.feed('f'); assert.deepStrictEqual(p.feed('x'), {count:0, op:'f', arg:'x'});
for (const L of LEVELS) { const t=Date.now(); const par = solvePar(parseLevel(L.map), L.allow); console.log(L.name, par, Date.now()-t+'ms'); assert.strictEqual(par, L.par, L.name); }
console.log('ok');

const g = parseLevel(`
#####
#@ *#
#####`);
assert.deepStrictEqual(g.start, [0,0]); assert.deepStrictEqual(g.gems, [[0,2]]);
console.log('frame ok');
