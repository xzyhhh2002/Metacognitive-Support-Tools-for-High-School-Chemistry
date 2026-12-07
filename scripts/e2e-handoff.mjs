/**
 * 师生交接验收：教师上传新 PDF → 校对一题 → 导出；另一浏览器配置导入 → 进入复盘。
 *
 * 用法：node scripts/e2e-handoff.mjs <教师端 ws> <学生端 ws> <PDF 路径>
 *
 * 两个 ws 必须来自**两个独立的浏览器配置**（不同的 --user-data-dir），
 * 这样才能证明交接不是靠同一份 localStorage。
 */
import fs from 'node:fs';
import path from 'node:path';

const teacherWs = process.argv[2];
const studentWs = process.argv[3];
const pdfPath = process.argv[4] || '.tmp/test-paper/new-paper.pdf';
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787/';
const DOWNLOAD_DIR = path.resolve('.tmp/downloads-handoff');

if (!teacherWs || !studentWs) {
  console.error('需要两个 CDP ws 地址：node scripts/e2e-handoff.mjs <teacher> <student> [pdf]');
  process.exit(2);
}
fs.rmSync(DOWNLOAD_DIR, { recursive: true, force: true });
fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
fs.mkdirSync('.tmp/e2e-handoff', { recursive: true });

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
}
await T.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOAD_DIR }).catch(() => {});

const has = (role) => `!!document.querySelector('[data-role="${role}"]')`;
const text = (role) => `(document.querySelector('[data-role="${role}"]')||{}).innerText || ''`;
const val = (role) => `(document.querySelector('[data-role="${role}"]')||{}).value || ''`;

async function waitFor(c, expr, label, timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await c.ev(expr)) return Date.now() - t0;
    await sleep(150);
  }
  throw new Error(`等待超时：${label}`);
}
async function click(c, role) {
  const ok = await c.ev(`(() => { const el = document.querySelector('[data-role="${role}"]'); if (!el) return false; el.click(); return true; })()`);
  if (!ok) throw new Error(`找不到可点击元素：${role}`);
  await sleep(180);
}
async function setValue(c, role, value) {
  const ok = await c.ev(`(() => {
    const el = document.querySelector('[data-role="${role}"]');
    if (!el) return false;
    const p = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype
      : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(p, 'value').set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    return true;
  })()`);
  if (!ok) throw new Error(`找不到输入框：${role}`);
  await sleep(150);
}

const out = {};

/* ------------------------- 教师端 ------------------------- */
await T.send('Page.navigate', { url: `${BASE}#/review/teacher` });
await waitFor(T, has('tab-paper'), '教师入口');
await T.ev(`(() => { document.querySelector('[data-role="tab-paper"]').click(); return true })()`);
await sleep(300);
await waitFor(T, has('pdf-input'), '教师端 PDF 输入框');

const b64 = fs.readFileSync(pdfPath).toString('base64');
const name = path.basename(pdfPath);
await T.ev(`(() => {
  const b64 = ${JSON.stringify(b64)};
  const bin = atob(b64); const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  const dt = new DataTransfer();
  dt.items.add(new File([arr], ${JSON.stringify(name)}, { type: 'application/pdf' }));
  const input = document.querySelector('[data-role="pdf-input"]');
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);

const tWait = await waitFor(T, has('editor-stem-0'), '拆题结果进入校对列表', 60000);
out.pdfWaitMs = tWait;
out.pdfStats = await T.ev(text('pdf-result'));
out.questionCount = await T.ev(`document.querySelectorAll('[data-role^="editor-item-"]').length`);

// 拆题原文（第 3 题：氩气题），用于记录 PDF 文字层里化学符号的样子
const rawStem = await T.ev(val('editor-stem-2'));
out.rawStem = rawStem.slice(0, 200);

/* 实际校对：改题号 + 合并一处边界（PDF 拆题常把相邻两题切错） */
await setValue(T, 'editor-no-2', '33');
await sleep(150);
// 合并最后两题，演示“手动修正题目边界”
const lastIdx = out.questionCount - 1;
await click(T, `editor-merge-${lastIdx - 1}`);
await sleep(250);
out.afterMergeCount = await T.ev(`document.querySelectorAll('[data-role^="editor-item-"]').length`);
out.editedNo = await T.ev(val('editor-no-2'));
out.editedStem = (await T.ev(val('editor-stem-2'))).slice(0, 80);
// 抽取阶段是否已经把下标与选项分开（决定老师还要手工改多少）
out.autoFixedSymbols = ['N₂', 'H₂', 'NH₃', '⇌'].every((s) => out.editedStem.includes(s));
out.autoSplitOptions = await T.ev(
  `(document.body.innerText.match(/识别到 \\d+ 个选项/g)||[]).slice(0,3).join(' | ')`,
);

await click(T, 'export-paper');
await sleep(1800);
const files = fs.readdirSync(DOWNLOAD_DIR).filter((f) => f.endsWith('.json'));
if (!files.length) throw new Error('教师端没有生成试卷文件');
const file = files.sort().pop();
const data = JSON.parse(fs.readFileSync(path.join(DOWNLOAD_DIR, file), 'utf8'));
out.exportFile = file;
out.exportQuestions = data.questions.length;
out.exportNo33 = data.questions.find((q) => q.no === 33);
if (!out.exportNo33) throw new Error('导出文件里没有第 33 题');

/* ------------------------- 学生端（另一浏览器配置） ------------------------- */
// 先落到站点上再读 localStorage（about:blank 会抛 SecurityError）
await S.send('Page.navigate', { url: BASE });
await waitFor(S, `location.origin !== 'null' && !!document.body`, '学生端页面加载');
const before = await S.ev(`(() => ({
  hasData: Object.keys(localStorage).filter((k) => k.startsWith('chem-meta')).length,
  ua: navigator.userAgent.slice(0, 60),
}))()`);
out.studentCleanState = before;
// 复用同一个独立配置时先把上一次的数据清掉，保证“从零开始”的可重复性
if (before.hasData !== 0) {
  await S.ev(`(() => { Object.keys(localStorage).filter((k) => k.startsWith('chem-meta')).forEach((k) => localStorage.removeItem(k)); return true; })()`);
  out.studentResetFrom = before.hasData;
  await S.send('Page.navigate', { url: `${BASE}#/review/paper` });
  await waitFor(S, has('paper-file-input'), '学生端导入输入框（清空后重进）');
}

await S.send('Page.navigate', { url: `${BASE}#/review/paper` });
await waitFor(S, has('paper-file-input'), '学生端导入输入框');
const b64json = fs.readFileSync(path.join(DOWNLOAD_DIR, file)).toString('base64');
await S.ev(`(() => {
  const b64 = ${JSON.stringify(b64json)};
  const bin = atob(b64); const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  const dt = new DataTransfer();
  dt.items.add(new File([arr], 'handoff.chempaper.json', { type: 'application/json' }));
  const input = document.querySelector('[data-role="paper-file-input"]');
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
})()`);

await waitFor(S, has('imported-pick-33'), '导入后出现第 33 题');
out.importStem = (await S.ev(text('imported-stem-33'))).slice(0, 120);
out.importNo = '33';

// 化学符号是否原样保留
out.symbolsKept = ['N₂', 'H₂', 'NH₃', '⇌'].every((s) => out.importStem.includes(s));

await click(S, 'imported-pick-33');
await waitFor(S, has('review-stem'), '进入复盘');
out.reviewStem = (await S.ev(text('review-stem'))).slice(0, 120);
out.reviewHasSymbols = ['N₂', 'H₂', 'NH₃', '⇌'].every((s) => out.reviewStem.includes(s));
out.reviewHash = await S.ev('location.hash');

fs.writeFileSync('.tmp/e2e-handoff/report.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));

const problems = [];
if (out.questionCount < 3) problems.push(`拆题数过少：${out.questionCount}`);
if (!out.exportNo33) problems.push('导出缺少第 33 题');
if (!out.symbolsKept) problems.push('导入后化学符号丢失');
if (!out.reviewHasSymbols) problems.push('复盘页化学符号丢失');
if (problems.length) {
  console.error('\n失败：\n- ' + problems.join('\n- '));
  T.ws.close();
  S.ws.close();
  process.exit(1);
}
console.log('\n交接验收通过。');
T.ws.close();
S.ws.close();
process.exit(0);