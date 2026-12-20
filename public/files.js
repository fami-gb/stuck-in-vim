// Every playable "file", and where it lives. Shared by the explorer and both game pages.
import { LEVELS } from './levels.js';
import { FIXES } from './fixes.js';

export const FILES = [
  ...LEVELS.map((L, i) => ({ name: `stage${i + 1}.txt`, title: L.name, par: L.par, page: './', i, store: 'hjkl.best' })),
  ...FIXES.map((F, i) => ({ name: `fix${i + 1}.js`, title: F.name, par: F.par, page: 'fix.html', i, store: 'fix.best' })),
];

export const hrefOf = f => `${f.page}#${f.name.replace(/\..*/, '')}`;
export const findFile = name => FILES.find(f => f.name === name);
// "#stage3" -> 2 when it names a file on this page
export const hashIndex = prefix => { const m = location.hash.match(new RegExp(`^#${prefix}(\\d+)$`)); return m ? Number(m[1]) - 1 : null; };
