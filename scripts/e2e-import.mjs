/**
 * 试卷交接：教师导出预置 8 题 → 全新学生配置导入 → 目标与图例一致（12-15 第 4 节）
 * 用法：node scripts/e2e-import.mjs <teacher ws> <student ws> <BASE>
 */
import fs from 'node:fs';
import path from 'node:path';

const teacherWs = process.argv[2];
const studentWs = process.argv[3];
const BASE = process.argv[4] || process.env.E2E_BASE || 'http://127.0.0.1:8787/';
const DOWNLOAD_DIR = path.resolve('.tmp/downloads-import');
fs.rmSync(DOWNLOAD_DIR, { recursive: true, force: true });
fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
fs.mkdirSync('.tmp/e2e-import', { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function connect(wsUrl) {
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
  const ready = new Promise((r) => ws.addEventListener('open', r, { once: true }));
  const send = (method, params = {}) =>
    new Promise((res) => {
      const id = ++seq;
      pending.set(id, res);
      ws.send(JSON.stringify({ id, method, params }));
    });
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300));
    return r.result?.result?.value;
  };
  return { ws, ready, send, ev };
}
const T = connect(teacherWs);
const S = connect(studentWs);
await Promise.all([T.ready, S.ready]);
for (const c of [T, S]) {
  await c.send('Page.enable');
  await c.send('Runtime.enable');
  await c.send('Network.enable');
  await c.send('Network.setCacheDisabled', { cacheDisabled: true });
  await c.send('Network.clearBrowserCache');
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
}
const has = (role) => `!!document.querySelector('[data-role="${role}"]')`;
const text = (role) => `(document.querySelector('[data-role="${role}"]')||{}).innerText || ''`;
async function waitFor(c, expr, label, timeout = 25000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await c.ev(expr)) return true;
    await sleep(130);
  }
  throw new Error(`等待超时：${label}`);
}
async function click(c, role) {
  const ok = await c.ev(`(() => { const el=document.querySelector('[data-role="${role}"]'); if(!el) return false; el.click(); return true; })()`);
  if (!ok) throw new Error(`找不到：${role}`);
  await sleep(180);
}
async function setValue(c, role, v) {
  await c.ev(`(() => {
    const el = document.querySelector('[data-role="${role}"]');
    const p = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype
      : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(p, 'value').set.call(el, ${JSON.stringify(v)});
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    return true;
  })()`);
  await sleep(140);
}

/* 1. 教师导出 */
await T.send('Page.navigate', { url: `${BASE}#/review/teacher` });
await waitFor(T, has('tab-paper'), '教师入口');
await click(T, 'tab-paper');
await waitFor(T, has('load-preset'), '备卷区');
await click(T, 'load-preset');
await sleep(300);
await T.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOAD_DIR }).catch(() => {});
await click(T, 'export-paper');
await sleep(1800);
const files = fs.readdirSync(DOWNLOAD_DIR).filter((f) => f.endsWith('.json'));
if (!files.length) throw new Error('没有导出文件');
const file = files.sort().pop();
const data = JSON.parse(fs.readFileSync(path.join(DOWNLOAD_DIR, file), 'utf8'));
const out = { exportFile: file, exportCount: data.questions.length, hasAnswerField: data.questions.some((q) => 'answer' in q) };
if (out.exportCount !== 8) throw new Error(`导出题数不是 8：${out.exportCount}`);
if (out.hasAnswerField) throw new Error('导出文件包含答案');

/* 2. 学生（全新配置）导入 */
await S.send('Page.navigate', { url: `${BASE}` });
await sleep(600);
const before = await S.ev(`Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).length`);
await S.ev(`(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).forEach(k=>localStorage.removeItem(k)); return true })()`);
await S.send('Page.navigate', { url: `${BASE}#/review/paper` });
await waitFor(S, has('paper-file-input'), '导入输入框');
const b64 = fs.readFileSync(path.join(DOWNLOAD_DIR, file)).toString('base64');
await S.ev(`(() => {
  const b64 = ${JSON.stringify(b64)};
  const bin = atob(b64); const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  const dt = new DataTransfer();
  dt.items.add(new File([arr], 'import.chempaper.json', { type: 'application/json' }));
  const input = document.querySelector('[data-role="paper-file-input"]');
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);
await waitFor(S, has('imported-pick-1'), '导入后列表');
const linked = await S.ev(`[...document.querySelectorAll('[data-role^="imported-stem-"]')].map((el) => {
  const row = el.closest('div');
  const sym = row ? row.querySelector('[role="img"]') : null;
  return sym ? sym.getAttribute('aria-label') : '';
})`);
const linkedCount = linked.filter((x) => x === '有配套练习').length;
out.cleanBefore = before;
out.linkedCount = linkedCount;
if (linkedCount !== 8) throw new Error(`导入后图例不是 8/8：${linkedCount}`);

/* 3. 从导入的第 1 题进入复盘，确认变式与预置一致 */
await click(S, 'imported-pick-1');
await waitFor(S, has('recall-choice-C'), '还原');
await click(S, 'recall-choice-C');
await setValue(S, 'recall-basis', '我当时觉得是这样');
const ids = await S.ev(`[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.value).filter(v=>v&&v!=='custom'&&v!=='unknown')`);
await setValue(S, 'recall-hardest', ids[0]);
await click(S, 'recall-next');
await waitFor(S, has('recap-next'), '核对');
await click(S, 'recap-next');
await waitFor(S, has('ai-turn'), '追问');
for (const t of ['我觉得是这样', '因为题目这样写', '我还是这样想']) {
  if (!(await S.ev(has('dialogue-input')))) break;
  await setValue(S, 'dialogue-input', t);
  await click(S, 'dialogue-send');
  await sleep(250);
}
await waitFor(S, has('diag-concept'), '错因');
await click(S, 'diag-concept');
await waitFor(S, has('summary-next'), '小结');
out.importedPractice = (await S.ev(text('summary-practice'))).trim();
await click(S, 'summary-next');
await waitFor(S, has('variant-stem'), '变式');
out.importedVariant = (await S.ev(text('variant-stem'))).trim().slice(0, 50);
if (!out.importedPractice.includes('换题迁移')) throw new Error(`导入第1题未恢复变式：${out.importedPractice}`);
if (!out.importedVariant.includes('H₂(g) + I₂(g)')) throw new Error(`导入第1题变式不对：${out.importedVariant}`);

fs.writeFileSync('.tmp/e2e-import/report.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
T.ws.close();
S.ws.close();
process.exit(0);