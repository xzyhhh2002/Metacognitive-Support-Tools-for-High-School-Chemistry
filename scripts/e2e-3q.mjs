/**
 * 三道题的匹配验收 + 试卷导出/导入交接验收。
 *
 * 用法：node scripts/e2e-3q.mjs <CDP ws> [equilibriumImg] [dilutionImg]
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const EQ_IMG = process.argv[3] || '.tmp/test-photo/question-a.png';
const DIL_IMG = process.argv[4] || '.tmp/test-photo/dilution.png';
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787/';
const DOWNLOAD_DIR = path.resolve('.tmp/downloads-3q');

if (!wsUrl) {
  console.error('缺少 CDP WebSocket 地址');
  process.exit(2);
}
fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
fs.mkdirSync('.tmp/e2e-3q', { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ws = new WebSocket(wsUrl);
let seq = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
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

async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result?.result?.value;
}
const has = (role) => `!!document.querySelector('[data-role="${role}"]')`;
const text = (role) => `(document.querySelector('[data-role="${role}"]')||{}).innerText || ''`;
async function waitFor(expr, label, timeout = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await ev(expr)) return true;
    await sleep(150);
  }
  throw new Error(`等待超时：${label}`);
}
async function click(role) {
  const ok = await ev(`(() => { const el = document.querySelector('[data-role="${role}"]'); if (!el) return false; el.click(); return true; })()`);
  if (!ok) throw new Error(`找不到可点击元素：${role}`);
  await sleep(150);
}
async function setValue(role, value) {
  const ok = await ev(`(() => {
    const el = document.querySelector('[data-role="${role}"]');
    if (!el) return false;
    const isSelect = el.tagName === 'SELECT';
    const proto = isSelect ? HTMLSelectElement.prototype
      : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event(isSelect ? 'change' : 'input', { bubbles: true }));
    return true;
  })()`);
  if (!ok) throw new Error(`找不到输入框：${role}`);
  await sleep(120);
}
async function goto(hashPath) {
  await send('Page.navigate', { url: `${BASE}${hashPath}` });
  await sleep(900);
}
async function uploadImage(imgPath) {
  const b64 = fs.readFileSync(imgPath).toString('base64');
  const name = path.basename(imgPath);
  await ev(`(() => {
    const b64 = ${JSON.stringify(b64)};
    const bin = atob(b64); const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([arr], ${JSON.stringify(name)}, { type: 'image/png' }));
    const input = document.querySelector('[data-role="file-input"]');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
}

const results = [];
async function step(name, fn) {
  try {
    const out = await fn();
    results.push({ name, ok: true, out });
    console.log(`  OK   ${name}`);
    return out;
  } catch (err) {
    results.push({ name, ok: false, err: err.message });
    console.log(`  FAIL ${name} -> ${err.message}`);
    return null;
  }
}

/** 走一遍复盘，返回答首问、练习名、是否无练习 */
async function runFlow({ basis, hardest = 's3', kc = 'eq-shift', stepId = 's2', answers, diagnosis = 'concept', choice = 'C' }) {
  await waitFor(has('recall-basis'), '还原想法页');
  // 有的题（如手动录入的简答题）没有选项，只能选「记不清」
  const hasOptions = await ev(`!!document.querySelector('[data-role="recall-choice-A"]')`);
  if (hasOptions && choice) await click(`recall-choice-${choice}`);
  else await click('recall-choice-unknown');
  await setValue('recall-basis', basis);
  // 「哪一步最没把握」的选项按题型生成，这里取第一个真实步骤，避免写死 id
  const stepIds = await ev(
    `[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.value).filter(v=>v && v!=='custom' && v!=='unknown')`,
  );
  const pickedStep = hardest && stepIds.includes(hardest) ? hardest : stepIds[0];
  await setValue('recall-hardest', pickedStep);
  await click('recall-next');

  await waitFor(has('recap-next'), '核对页');
  // 知识点按题型生成，取第一个可用的，不写死 id
  const kcRole = await ev(
    `(document.querySelector('[data-role^="kc-"]')||{}).getAttribute ? (document.querySelector('[data-role^="kc-"]').getAttribute('data-role')) : null`,
  );
  if (kcRole) await click(kcRole);
  await click(`step-${pickedStep}`);
  await click('recap-next');

  await waitFor(has('ai-turn'), '追问开始');
  const firstProbe = await ev(`(document.querySelectorAll('[data-role="ai-turn"]')[0]||{}).innerText || ''`);
  const branch = await ev(`(document.body.innerText.match(/分支 [A-D][^\\n]*/)||[''])[0]`);

  for (const a of answers) {
    const stillOpen = await ev(has('dialogue-input'));
    if (!stillOpen) break; // 预设追问已经问完，直接进入错因确认
    const before = await ev(`document.querySelectorAll('[data-role="ai-turn"]').length`);
    await setValue('dialogue-input', a);
    await click('dialogue-send');
    await waitFor(`document.querySelectorAll('[data-role="ai-turn"]').length > ${before}`, '下一轮追问');
  }

  await waitFor(has(`diag-${diagnosis}`), '错因按钮');
  await click(`diag-${diagnosis}`);
  await waitFor(has('summary-next'), '小结');
  const practiceText = await ev(text('summary-practice'));
  const causeText = await ev(text('summary-cause'));
  await click('summary-next');
  await waitFor(has('variant-submit') + '||' + has('variant-finish'), '练习页');

  const noPractice = (await ev(has('no-practice'))) === true;
  const practiceStem = ((await ev(text('variant-stem'))) || '').slice(0, 60);
  return { branch, firstProbe, practiceText, causeText, noPractice, practiceStem };
}

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
// 线上复验时，缓存的旧 index.html 会让新代码“看起来没生效”
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Network.clearBrowserCache');
await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOAD_DIR }).catch(() => {});

await send('Page.navigate', { url: BASE });
await sleep(900);
await ev(`(() => { Object.keys(localStorage).filter((k) => k.startsWith('chem-meta')).forEach((k) => localStorage.removeItem(k)); return true; })()`);

/* ---------------- 题① 氩气题：两种理由 ---------------- */
let q1a = null;
await step('① 氩气题 · 理由「压强增大所以右移」', async () => {
  await goto('#/review/paper');
  await waitFor(has('paper-pick-3'), '试卷列表');
  await click('paper-pick-3');
  q1a = await runFlow({
    basis: '压强增大，所以平衡右移',
    answers: ['氩气充进去压强变大了', '恒容', '不会'],
    diagnosis: 'concept',
  });
  if (!/氮气|N₂/.test(q1a.firstProbe)) throw new Error(`首问未指向本题物质：${q1a.firstProbe}`);
  return q1a;
});

let q1b = null;
await step('① 氩气题 · 理由「漏读恒容」', async () => {
  await goto('#/review/paper');
  await waitFor(has('paper-pick-3'), '试卷列表');
  await click('paper-pick-3');
  q1b = await runFlow({
    basis: '恒容下充入氩气各组分浓度不变，平衡不移动；但我当时漏读了「恒容」',
    hardest: 's1',
    stepId: 's1',
    answers: ['恒容', '先找容器条件是不是恒容', '列条件之前'],
    diagnosis: 'condition',
  });
  if (q1a.firstProbe === q1b.firstProbe) throw new Error('两种理由的首问相同，未区分');
  if (q1a.practiceText === q1b.practiceText) throw new Error('两种理由的练习相同，未区分');
  return q1b;
});

/* ---------------- 题② 非氮气的平衡题（题库 eq-c5：SO₂/O₂/SO₃ 判 Q 与 K） ---------------- */
let q2 = null;
await step('② SO₂/O₂/SO₃ 题（题干无氮气）· 追问应对应本题', async () => {
  await send('Page.navigate', { url: `${BASE}#/review/bank/eq-c5` });
  await sleep(1200);
  q2 = await runFlow({
    basis: 'Q 小于 K，所以平衡向正反应方向移动',
    answers: ['我代入了三种物质的浓度', '确认了', 'Q 比 K 小就往正方向'],
    diagnosis: 'reasoning',
  });
  const probeMentionsOwn =
    /Q|K|SO|浓度/.test(q2.firstProbe) && !/氮气|氩气/.test(q2.firstProbe);
  if (!probeMentionsOwn) throw new Error(`追问没有对应本题：${q2.firstProbe}`);
  return q2;
});

/* ---------------- 题③ 盐酸稀释（题库未覆盖） ---------------- */
let q3 = null;
await step('③ 盐酸稀释题（含“浓度”二字）· 应明确显示暂无匹配练习', async () => {
  await goto('#/review/upload');
  await waitFor(has('file-input'), '上传框');
  await uploadImage(DIL_IMG);
  await waitFor(has('ocr-stem'), '识别完成', 180000);
  const stem = await ev(`document.querySelector('[data-role="ocr-stem"]').value`);
  if (!/盐酸|稀释|mol/.test(stem)) throw new Error(`识别题干不含关键信息：${stem.slice(0, 60)}`);
  await click('confirm-question');
  await sleep(800);
  q3 = await runFlow({
    basis: '浓度变小了，因为体积变大了',
    answers: ['c1V1 = c2V2', '稀释后的', '没有'],
    diagnosis: 'concept',
    choice: 'C',
  });
  if (!q3.noPractice) throw new Error('盐酸题不应匹配到练习，却出现了练习');
  const hasNoPracticeNote = await ev(`document.body.innerText.includes('暂无匹配练习') || document.body.innerText.includes('暂时没有匹配的练习')`);
  if (!hasNoPracticeNote) throw new Error('页面没有明确显示“暂无匹配练习”');
  const keepsImage = await ev(has('no-practice-image'));
  if (!keepsImage) throw new Error('无练习时没有保留原图');
  q3.keepsImage = keepsImage;
  q3.stemHead = stem.slice(0, 40);
  return q3;
});

/* ---------------- 试卷导出 / 导入（模拟两台设备） ---------------- */
let exportInfo = null;
await step('教师端：载入预置试卷 → 改题号 → 导出文件', async () => {
  await goto('#/review/teacher');
  await waitFor(has('tab-paper'), '教师入口');
  await click('tab-paper');
  await waitFor(has('load-preset'), '载入预置试卷');
  await click('load-preset');
  await waitFor(has('editor-no-0'), '校对列表');
  await setValue('editor-no-0', '101');
  await setValue('editor-stem-0', '【老师改过的第 101 题】一定温度下，在恒容密闭容器中，反应 N₂(g) + 3H₂(g) ⇌ 2NH₃(g) 已达平衡。充入少量氩气后，平衡将如何移动？');
  await click('export-paper');
  await sleep(1500);
  const files = fs.readdirSync(DOWNLOAD_DIR).filter((f) => f.endsWith('.json'));
  if (!files.length) throw new Error('没有生成试卷文件');
  const file = files.sort().pop();
  const data = JSON.parse(fs.readFileSync(path.join(DOWNLOAD_DIR, file), 'utf8'));
  exportInfo = { file, questions: data.questions.length, firstNo: data.questions[0].no, firstStem: data.questions[0].stem.slice(0, 30) };
  if (!data.questions.some((q) => q.no === 101)) throw new Error('导出的文件里没有第 101 题');
  return exportInfo;
});

let importInfo = null;
await step('学生端（独立会话）：清空本地数据 → 导入试卷 → 按题号复盘', async () => {
  // 模拟另一台设备：新建一个干净的标签页上下文并清空 localStorage
  await ev(`(() => { localStorage.clear(); return true; })()`);
  await goto('#/review/paper');
  await waitFor(has('paper-file-input'), '导入输入框');
  const b64 = fs.readFileSync(path.join(DOWNLOAD_DIR, exportInfo.file)).toString('base64');
  await ev(`(() => {
    const b64 = ${JSON.stringify(b64)};
    const bin = atob(b64); const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([arr], 'imported.chempaper.json', { type: 'application/json' }));
    const input = document.querySelector('[data-role="paper-file-input"]');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await waitFor(has('imported-pick-101'), '导入后的题目列表');
  const stem = await ev(text('imported-stem-101'));
  await click('imported-pick-101');
  await waitFor(has('review-stem'), '进入复盘');
  const reviewStem = await ev(text('review-stem'));
  if (!reviewStem.includes('老师改过的第 101 题')) throw new Error('复盘题干与导入文件不一致');
  importInfo = { listStem: stem.slice(0, 30), reviewStem: reviewStem.slice(0, 30) };
  return importInfo;
});

fs.writeFileSync('.tmp/e2e-3q/report.json', JSON.stringify({ q1a, q1b, q2, q3, exportInfo, importInfo, results }, null, 2));

const failed = results.filter((r) => !r.ok);
console.log(`\n通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
ws.close();
process.exit(failed.length ? 1 : 0);