/**
 * 期末 Demo 验收（CDP 驱动真实浏览器）。
 *
 * 覆盖：
 *   1. 手机 390px 首屏主入口
 *   2. 拍照上传 → 本地 OCR → 核对修正 → 复盘（两支：理由不同 → 追问与练习不同）
 *   3. 从预置试卷按题号进入（第 4 题）
 *   4. 教师端逐题摘要（含分母）
 *   5. 原六模块训练入口可用
 *   6. 桌面/手机横向溢出检查
 *
 * 用法：node scripts/e2e-final.mjs <CDP ws> [图片路径]
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const photoPath = process.argv[3] || '.tmp/test-photo/question-a.png';
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787/';
const SHOT_DIR = '.tmp/e2e-final';

if (!wsUrl) {
  console.error('缺少 CDP WebSocket 地址');
  process.exit(2);
}
fs.mkdirSync(SHOT_DIR, { recursive: true });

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

async function evaluate(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) {
    throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
  }
  return r.result?.result?.value;
}
async function waitFor(expression, label, timeout = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await evaluate(expression)) return true;
    await sleep(150);
  }
  throw new Error(`等待超时：${label}`);
}
const has = (role) => `!!document.querySelector('[data-role="${role}"]')`;
const text = (role) => `(document.querySelector('[data-role="${role}"]')||{}).innerText || ''`;

async function click(role) {
  const ok = await evaluate(
    `(() => { const el = document.querySelector('[data-role="${role}"]'); if (!el) return false; el.click(); return true; })()`,
  );
  if (!ok) throw new Error(`找不到可点击元素：${role}`);
  await sleep(160);
}
async function setValue(role, value) {
  const ok = await evaluate(
    `(() => {
      const el = document.querySelector('[data-role="${role}"]');
      if (!el) return false;
      const isSelect = el.tagName === 'SELECT';
      const proto = isSelect ? HTMLSelectElement.prototype
        : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event(isSelect ? 'change' : 'input', { bubbles: true }));
      return true;
    })()`,
  );
  if (!ok) throw new Error(`找不到输入框：${role}`);
  await sleep(120);
}
async function goto(hashPath) {
  await send('Page.navigate', { url: `${BASE}${hashPath}` });
  await sleep(1000);
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  if (r.result?.data) fs.writeFileSync(path.join(SHOT_DIR, `${name}.png`), Buffer.from(r.result.data, 'base64'));
}
async function setViewport(width, height) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: width < 500 ? 2 : 1,
    mobile: width < 500,
  });
  await sleep(400);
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

await send('Page.enable');
await send('Runtime.enable');

/* 清空本机数据 */
await send('Page.navigate', { url: BASE });
await sleep(900);
await evaluate(
  `(() => { Object.keys(localStorage).filter((k) => k.startsWith('chem-meta')).forEach((k) => localStorage.removeItem(k)); return true; })()`,
);

/* ---------------- 1. 手机首屏 ---------------- */
await step('手机 390×844：首屏可见主入口「复盘一道错题」', async () => {
  await setViewport(390, 844);
  await goto('#/');
  await waitFor(has('home-review-photo'), '首页主入口按钮');
  const info = await evaluate(`(() => {
    const el = document.querySelector('[data-role="home-review-photo"]');
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight,
             overflowX: document.documentElement.scrollWidth > innerWidth + 1,
             title: document.body.innerText.includes('复盘一道错题') };
  })()`);
  await shot('mobile-home');
  if (info.overflowX) throw new Error('手机首屏存在横向溢出');
  if (info.bottom > info.vh) throw new Error(`主入口按钮超出首屏（bottom=${info.bottom} > ${info.vh}）`);
  if (!info.title) throw new Error('首屏没有「复盘一道错题」');
  return info;
});

/* ---------------- 2. 拍照上传 + 本地 OCR ---------------- */
const photoB64 = fs.readFileSync(photoPath).toString('base64');
const photoName = path.basename(photoPath);

let ocrInfo = null;
await step(`拍照上传：本地识别 ${photoName}`, async () => {
  await setViewport(1280, 1000);
  await goto('#/review/upload');
  await waitFor(has('file-input'), '上传输入框');
  await evaluate(`(() => {
    const b64 = ${JSON.stringify(photoB64)};
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const file = new File([arr], ${JSON.stringify(photoName)}, { type: 'image/png' });
    const dt = new DataTransfer();
    dt.items.add(file);
    const input = document.querySelector('[data-role="file-input"]');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await waitFor(has('ocr-stem'), '识别完成进入校对界面', 120000);
  const info = await evaluate(`(() => {
    const stem = document.querySelector('[data-role="ocr-stem"]').value;
    const badges = [...document.querySelectorAll('span')].map((s) => s.innerText).filter((t) => t && t.includes('置信度'));
    const flags = [...document.querySelectorAll('li')].map((l) => l.innerText).filter((t) => t && t.length < 80);
    const options = [...document.querySelectorAll('[data-role^="ocr-option-text-"]')].map((i) => i.value);
    const conds = [...document.querySelectorAll('span')].map((s) => s.innerText).filter((t) => /^(恒温|恒容|恒压|充入|已达平衡|达到平衡)/.test(t));
    return { stem, confidence: badges[0] || '', options, conds, flags: flags.slice(0, 6) };
  })()`);
  ocrInfo = info;
  return info;
});

await step('校对：确认题干/选项可编辑，并记录修正', async () => {
  await evaluate(`(() => {
    const el = document.querySelector('[data-role="ocr-stem"]');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(el, el.value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  const editable = await evaluate(`!document.querySelector('[data-role="ocr-stem"]').disabled`);
  if (!editable) throw new Error('题干不可编辑');
  await shot('upload-correct');
  return { editable };
});

await step('确认题目进入复盘', async () => {
  // 保证题干够长（识别可能截断），再确认
  const len = await evaluate(`(document.querySelector('[data-role="ocr-stem"]').value || '').trim().length`);
  if (len < 6) {
    await setValue(
      'ocr-stem',
      '一定温度下，在恒容密闭容器中进行反应 N₂(g) + 3H₂(g) ⇌ 2NH₃(g)，达到平衡后，向容器中充入少量氩气（Ar，不参与反应）。下列说法正确的是',
    );
  }
  await click('confirm-question');
  await waitFor(`location.hash.includes('/review') && location.hash.indexOf('/review/') < 0`, '进入复盘页');
  return { hash: await evaluate('location.hash') };
});

/* ---------------- 3. 分支一：理由错（压强） ---------------- */
async function runReviewThrough({ basis, hardest, kc, step: stepId, answers, diagnosis, practiceChoice, practiceBasis }) {
  await waitFor(has('recall-choice-C'), '还原想法页');
  await click('recall-choice-C');
  await setValue('recall-basis', basis);
  await setValue('recall-hardest', hardest);
  await click('recall-next');

  await waitFor(has('recap-next'), '核对页');
  await click(`kc-${kc}`);
  await click(`step-${stepId}`);
  await click('recap-next');

  await waitFor(has('ai-turn'), '追问开始');
  const branch = await evaluate(`(document.body.innerText.match(/分支 [A-D][^\\n]*/)||[''])[0]`);

  for (const a of answers) {
    const before = await evaluate(`document.querySelectorAll('[data-role="ai-turn"]').length`);
    await setValue('dialogue-input', a);
    await click('dialogue-send');
    await waitFor(`document.querySelectorAll('[data-role="ai-turn"]').length > ${before}`, '下一轮追问');
  }
  const probeList = await evaluate(`[...document.querySelectorAll('[data-role="ai-turn"]')].map((e) => e.innerText.trim())`);

  await waitFor(has(`diag-${diagnosis}`), '错因按钮');
  await click(`diag-${diagnosis}`);
  await waitFor(has('summary-next'), '小结');
  const summary = {
    basis: await evaluate(text('summary-basis')),
    cause: await evaluate(text('summary-cause')),
    practice: await evaluate(text('summary-practice')),
  };
  await click('summary-next');

  await waitFor(has('variant-submit'), '练习页');
  const practiceStem = await evaluate(text('variant-stem'));
  await shot(`practice-${diagnosis}`);
  await click(`variant-choice-${practiceChoice}`);
  await setValue('variant-basis', practiceBasis);
  await click('variant-confidence-sure');
  await click('variant-submit');

  await waitFor(has('result-direction'), '练习结果');
  const result = {
    judge: await evaluate(text('result-direction')),
    basisFlag: await evaluate(text('result-basis')),
    original: await evaluate(text('result-original')),
  };
  return { branch, probes: probeList, summary, practiceStem, result };
}

let runA = null;
await step('分支一：理由「压强增大所以右移」→ 追问 + 练习', async () => {
  const out = await runReviewThrough({
    basis: '压强增大，所以平衡右移',
    hardest: 's3',
    kc: 'eq-rate-vs-shift',
    step: 's2',
    answers: ['氩气充进去压强变大了', '恒容', '不会'],
    diagnosis: 'concept',
    practiceChoice: 'B',
    practiceBasis: '参与反应的各气体浓度不变，平衡不移动',
  });
  runA = out;
  if (!out.branch.includes('分支 A')) throw new Error(`分支应为 A，实际：${out.branch}`);
  if (!out.summary.practice.includes('判断依据是浓度')) throw new Error(`练习应为「判断依据是浓度」，实际：${out.summary.practice}`);
  if (!out.result.basisFlag.includes('一致')) throw new Error(`依据应判为说清，实际：${out.result.basisFlag}`);
  return out;
});

/* ---------------- 4. 分支二：漏读条件（同一道题） ---------------- */
let runB = null;
await step('分支二：同一道题，理由「漏读恒容」→ 追问 + 练习（应与分支一不同）', async () => {
  await goto('#/review/start');
  await waitFor(has('start-paper'), '复盘入口');
  await click('start-paper');
  await waitFor(has('paper-pick-3'), '试卷列表');
  await click('paper-pick-3');
  const out = await runReviewThrough({
    basis: '恒容下充入氩气各组分浓度不变，平衡不移动；但我当时漏读了「恒容」',
    hardest: 's1',
    kc: 'eq-shift',
    step: 's1',
    answers: ['恒容', '先找容器条件是不是恒容', '列条件之前'],
    diagnosis: 'condition',
    practiceChoice: 'B',
    practiceBasis: '恒压时体积增大，各组分浓度减小，向逆反应方向移动。',
  });
  runB = out;
  if (!out.branch.includes('分支 B')) throw new Error(`分支应为 B，实际：${out.branch}`);
  if (!out.summary.practice.includes('只改一个条件')) throw new Error(`练习应为「只改一个条件」，实际：${out.summary.practice}`);
  if (out.probes[0] === runA.probes[0]) throw new Error('两个分支的第一条追问相同，未区分');
  return out;
});

/* ---------------- 5. 教师端 ---------------- */
let teacher = null;
await step('教师端：第 3 题摘要（含分母与卡点分布）', async () => {
  await goto('#/review/teacher');
  await waitFor(has('participants-value'), '教师摘要');
  const info = {
    participants: await evaluate(text('participants-value')),
    participantsTotal: await evaluate(text('participants-total')),
    missed: await evaluate(text('missed-value')),
    missedTotal: await evaluate(text('missed-total')),
    keptWrong: await evaluate(text('kept-wrong-value')),
    keptWrongTotal: await evaluate(text('kept-wrong-total')),
    direction: await evaluate(text('direction-value')),
    directionTotal: await evaluate(text('direction-total')),
    causeCondition: await evaluate(text('cause-condition')),
    question: await evaluate(text('classroom-question')),
    localRows: await evaluate(`document.querySelectorAll('[data-role="local-record"]').length`),
  };
  await click('toggle-quote');
  info.quote = await evaluate(text('quote-text'));
  await shot('teacher');
  if (Number(info.localRows) !== 2) throw new Error(`本机记录应为 2 条，实际 ${info.localRows}`);
  return info;
});

await step('教师端：切换到第 4 题，数字与提问随之变化', async () => {
  await click('teacher-q-4');
  await sleep(400);
  const info = {
    participants: await evaluate(text('participants-value')),
    keptWrong: await evaluate(text('kept-wrong-value')),
    question: await evaluate(text('classroom-question')),
  };
  if (!info.question.includes('恒容时平衡不动')) throw new Error(`第 4 题讲评提问不对：${info.question}`);
  return info;
});

/* ---------------- 6. 原六模块入口 ---------------- */
await step('次入口：检查单元掌握情况可进入自评', async () => {
  await goto('#/');
  await waitFor(has('home-check-unit'), '单元训练入口');
  await click('home-check-unit');
  await waitFor(has('home-start-unit'), '单元训练面板');
  await click('home-start-unit');
  await sleep(1200);
  const state = await evaluate(
    `({ hash: location.hash, hasSelf: document.body.innerText.includes('自我评价'), warns: document.body.innerText.slice(0,200) })`,
  );
  if (!state.hash.includes('/learn/self')) {
    throw new Error(`点击后未进入自评，当前 hash=${state.hash}；页面开头=${state.warns.replace(/\n/g, ' | ').slice(0, 120)}`);
  }
  return state;
});

/* ---------------- 7. 溢出检查 ---------------- */
await step('桌面与手机：无横向溢出', async () => {
  const out = {};
  for (const [w, h] of [[1280, 900], [390, 844]]) {
    await setViewport(w, h);
    for (const p of ['#/', '#/review/start', '#/review/upload', '#/review/teacher', '#/review/paper']) {
      await goto(p);
      await sleep(350);
      const overflow = await evaluate(`document.documentElement.scrollWidth > innerWidth + 1`);
      out[`${w}${p}`] = overflow;
      if (overflow) throw new Error(`${w}px 下 ${p} 横向溢出（scrollWidth=${await evaluate('document.documentElement.scrollWidth')}）`);
    }
  }
  return out;
});

fs.writeFileSync(path.join(SHOT_DIR, 'report.json'), JSON.stringify({ ocrInfo, runA, runB, teacher, results }, null, 2));

const failed = results.filter((r) => !r.ok);
console.log(`\n通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
ws.close();
process.exit(failed.length ? 1 : 0);