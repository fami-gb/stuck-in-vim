// Runs a puzzle's code and test. evaluate() is sync (node tests); judge() runs it in a Worker with a timeout
// so an infinite loop typed by the player can't freeze the page.
export function evaluate(code, test) {
  // eslint-disable-next-line no-new-func
  return new Function(`"use strict";\n${code}\nreturn (${test});`)();
}

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const WORKER = `onmessage = e => {
  try { postMessage({ ok: true, value: JSON.stringify((${evaluate.toString()})(e.data.code, e.data.test)) }); }
  catch (err) { postMessage({ ok: false, error: err.name + ': ' + err.message }); }
};`;

export function judge(code, test, timeout = 1000) {
  return new Promise(resolve => {
    const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
    const w = new Worker(url);
    const done = res => { clearTimeout(timer); w.terminate(); URL.revokeObjectURL(url); resolve(res); };
    const timer = setTimeout(() => done({ ok: false, error: 'Timeout: 1秒で終わりませんでした（無限ループ?）' }), timeout);
    w.onmessage = e => done(e.data.ok ? { ok: true, value: e.data.value === undefined ? undefined : JSON.parse(e.data.value) } : e.data);
    w.onerror = e => { e.preventDefault(); done({ ok: false, error: e.message }); };
    w.postMessage({ code, test });
  });
}
