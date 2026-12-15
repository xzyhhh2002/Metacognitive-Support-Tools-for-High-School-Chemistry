/**
 * 学生反馈与教师首次记录：正确选项 + 错误/不完整/正确理由（12-15 第 2 节）
 * 用法：node scripts/e2e-feedback.mjs <CDP ws> <BASE>
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const BASE = process.argv[3] || 'http://127.0.0.1:8787/';
const OUT = '.tmp/e2e-feedback';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ws = new WebSocket(wsUrl);
let seq = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
});
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
const send = (method, params = {}) =>
  new Promise((res) => {
    const id = ++seq;
    pending.set(id, res);
    ws.send(JSON.stringify({ id, method, params }));
  });
const ev = async (x) => {
  const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 250));
  return r.result?.result?.value;
};
const has = (role) => `!!document.querySelector('[data-role="${role}"]')`;
const text = (role) => `(document.querySelector('[data-role="${role}"]')||{}).innerText || ''`;
async function waitFor(expr, label, timeout = 25000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await ev(expr)) return true;
    await sleep(130);
  }
  throw new Error(`等待超时：${label}`);
}
const click = async (role) => {
  const ok = await ev(`(() => { const el=document.querySelector('[data-role="${role}"]'); if(!el) return false; el.click(); return true; })()`);
  if (!ok) throw new Error(`找不到：${role}`);
  await sleep(180);
};
const setValue = async (role, v) => {
  await ev(`(() => {
    const el = document.querySelector('[data-role="${role}"]');
    if (!el) throw new Error('missing ${role}');
    const p = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype
      : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(p, 'value').set.call(el, ${JSON.stringify(v)});
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    return true;
  })()`);
  await sleep(140);
};
const goto = async (hash) => {
  await send('Page.navigate', { url: `${BASE}${hash}` });
  await sleep(1000);
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  if (r.result?.data) fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(r.result.data, 'base64'));
};

async function runCase(label, no, diag, choice, basis, expectFeedbackWords, expectTeacher) {
  await send('Page.navigate', { url: `${BASE}?t=${Date.now()}` });
  await sleep(1200);
  await ev(`(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta.review')).forEach(k=>localStorage.removeItem(k)); return true })()`);
  await goto('#/review/paper');
  await waitFor(has(`paper-pick-${no}`), '试卷');
  await click(`paper-pick-${no}`);
  await waitFor(has('recall-choice-C'), '还原');
  await click('recall-choice-C');
  await setValue('recall-basis', '我当时觉得是这样');
  const ids = await ev(`[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.value).filter(v=>v&&v!=='custom'&&v!=='unknown')`);
  await setValue('recall-hardest', ids[0]);
  await click('recall-next');
  await waitFor(has('recap-next'), '核对');
  await click('recap-next');
  await waitFor(has('ai-turn'), '追问');
  for (const t of ['我觉得是这样', '因为题目这样写', '我还是这样想']) {
    if (!(await ev(has('dialogue-input')))) break;
    await setValue('dialogue-input', t);
    await click('dialogue-send');
    await sleep(250);
  }
  await waitFor(has(`diag-${diag}`), '错因');
  await click(`diag-${diag}`);
  await waitFor(has('summary-next'), '小结');
  await click('summary-next');
  await waitFor(has('variant-stem'), '变式');
  await click(`variant-choice-${choice}`);
  await setValue('variant-basis', basis);
  await click('variant-confidence-sure');
  await click('variant-submit');
  await waitFor(has('result-basis'), '结果');
  const feedback = (await ev(text('result-basis'))).trim();
  const verdict = (await ev(text('result-direction'))).trim();
  const ok = expectFeedbackWords.every((w) => feedback.includes(w));
  await shot(`result-${label}`);
  // 教师端：查看最后一条本机记录的首次理由判定
  await goto('#/review/teacher');
  await waitFor(has('participants-value'), '教师页');
  const rows = await ev(`[...document.querySelectorAll('[data-role="local-record"]')].map(r=>r.innerText)`);
  const last = rows[rows.length - 1] || '';
  const teacherOk = last.includes(expectTeacher);
  console.log(`  ${ok && teacherOk ? 'OK  ' : 'FAIL'} ${label} | 学生反馈：${feedback} | 教师：${last.replace(/\s+/g, ' ').slice(0, 80)}`);
  return { label, ok: ok && teacherOk, feedback, verdict, teacher: last };
}

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Network.clearBrowserCache');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `${BASE}?t=${Date.now()}` });
await sleep(1400);
await ev(`(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).forEach(k=>localStorage.removeItem(k)); return true })()`);

const results = [];
results.push(await runCase('q1-rate-zero', 1, 'concept', 'C', '各组分浓度不变，正逆反应速率都是0。', ['相反', '不为零'], '明确相反'));
results.push(await runCase('q7-option-only', 7, 'reasoning', 'B', 'K=4.0', ['只写出了结论'], '依据不足'));
results.push(await runCase('q7-k8', 7, 'reasoning', 'B', 'H₂和I₂平衡浓度均为0.10，所以K=8.0。', ['不一致'], '明确相反'));
results.push(await runCase('q7-excluded-value', 7, 'reasoning', 'B', '0.25 是倒数，平衡时两者均为0.10，所以 K=4.0。', ['关键依据'], '说清'));
results.push(await runCase('q8-direction', 8, 'reasoning', 'B', '增大压强使平衡向气体物质的量更多的一边移动，所以氨的产率提高。', ['相反'], '明确相反'));

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n通过 ${results.length - failed} 项，失败 ${failed} 项`);
ws.close();
process.exit(failed ? 1 : 0);