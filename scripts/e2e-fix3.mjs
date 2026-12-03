/**
 * 三个线上复盘问题的验收：
 *   路径一：预置卷第 3 题 —— 提交原话前不得出现「平衡不移动」这类结论
 *   路径二：导入无选项盐酸稀释题 —— 填写原答案 0.1 mol/L、自己填写计算卡点，走到小结
 *
 * 用法：node scripts/e2e-fix3.mjs <CDP ws>
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787/';
const SHOT_DIR = '.tmp/e2e-fix3';
if (!wsUrl) {
  console.error('缺少 CDP WebSocket 地址');
  process.exit(2);
}
fs.mkdirSync(SHOT_DIR, { recursive: true });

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
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result?.result?.value;
};
const has = (role) => `!!document.querySelector('[data-role="${role}"]')`;
const text = (role) => `(document.querySelector('[data-role="${role}"]')||{}).innerText || ''`;
const bodyText = () => ev('document.body.innerText');
async function waitFor(expr, label, timeout = 25000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await ev(expr)) return Date.now() - t0;
    await sleep(140);
  }
  throw new Error(`等待超时：${label}`);
}
async function click(role) {
  const ok = await ev(`(() => { const el=document.querySelector('[data-role="${role}"]'); if(!el) return false; el.click(); return true; })()`);
  if (!ok) throw new Error(`找不到可点击元素：${role}`);
  await sleep(160);
}
async function setValue(role, v) {
  const ok = await ev(`(() => {
    const el = document.querySelector('[data-role="${role}"]');
    if (!el) return false;
    const p = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype
      : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(p, 'value').set.call(el, ${JSON.stringify(v)});
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    return true;
  })()`);
  if (!ok) throw new Error(`找不到输入框：${role}`);
  await sleep(140);
}
async function goto(hashPath) {
  await send('Page.navigate', { url: `${BASE}${hashPath}` });
  await sleep(900);
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  if (r.result?.data) fs.writeFileSync(path.join(SHOT_DIR, `${name}.png`), Buffer.from(r.result.data, 'base64'));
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
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Network.clearBrowserCache');
await send('Page.navigate', { url: BASE });
await sleep(800);
await ev(`(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).forEach(k=>localStorage.removeItem(k)); return true })()`);

/* ---------------- 路径一：预置卷第 3 题，提交原话前不泄露结论 ---------------- */
let leak = null;
await step('路径一：选题卡不含结论', async () => {
  await goto('#/review/paper');
  await waitFor(has('paper-pick-3'), '试卷列表');
  const body = await bodyText();
  await shot('p1-paper-list');
  const bad = ['平衡不移动', '浓度不变，平衡不移动', '向正反应方向移动，后'].filter((s) => body.includes(s));
  // 选项「不移动」本身属于题目内容，允许出现；这里只查带“平衡”的结论与 focus 文案
  if (bad.length) throw new Error(`选题卡泄露结论：${bad.join(' / ')}`);
  return { checked: true };
});

await step('路径一：复盘页（未提交原话）不含结论', async () => {
  await click('paper-pick-3');
  await waitFor(has('recall-basis'), '复盘页');
  const body = await bodyText();
  await shot('p1-recall');
  if (body.includes('平衡不移动')) throw new Error('复盘页出现「平衡不移动」');
  if (body.includes('浓度不变，平衡不移动')) throw new Error('复盘页出现 focus 结论文案');
  if (!body.includes('我当时选的是')) throw new Error('缺少「我当时选的是」');
  return { hasOptions: true };
});

await step('路径一：提交原话后仍可正常推进', async () => {
  await click('recall-choice-C');
  await setValue('recall-basis', '压强增大，所以平衡右移');
  // 步骤选项应来自“惰性气体/恒容”题型
  const opts = await ev(`[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.textContent)`);
  leak = { stepOptions: opts };
  if (!opts.some((t) => t.includes('恒容') || t.includes('惰性气体'))) {
    throw new Error(`题型步骤不对：${opts.join(' / ')}`);
  }
  if (!opts.includes('其他（自己填写这一步）')) throw new Error('缺少“自己填写”选项');
  await setValue('recall-hardest', 's2');
  await click('recall-next');
  await waitFor(has('recap-next'), '核对页');
  return { stepOptions: opts };
});

/* ---------------- 路径二：无选项盐酸稀释题 ---------------- */
const paper = {
  format: 'chem-meta-paper',
  version: 1,
  title: '盐酸稀释 · 单题（无选项）',
  exportedAt: new Date().toISOString(),
  verified: true,
  questions: [
    {
      no: 12,
      stem: '取 10 mL 2.0 mol·L⁻¹ 的盐酸，加水稀释至 250 mL。稀释后盐酸的物质的量浓度是多少？请写出计算过程。',
      options: [],
      conditions: ['稀释'],
    },
  ],
};
const paperPath = path.join(SHOT_DIR, 'dilution-paper.chempaper.json');
fs.writeFileSync(paperPath, JSON.stringify(paper, null, 2));

let p2 = null;
await step('路径二：导入无选项题并进入复盘', async () => {
  await goto('#/review/paper');
  await waitFor(has('paper-file-input'), '导入输入框');
  const b64 = fs.readFileSync(paperPath).toString('base64');
  await ev(`(() => {
    const b64 = ${JSON.stringify(b64)};
    const bin = atob(b64); const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([arr], 'dilution.chempaper.json', { type: 'application/json' }));
    const input = document.querySelector('[data-role="paper-file-input"]');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await waitFor(has('imported-pick-12'), '导入后的第 12 题');
  await click('imported-pick-12');
  await waitFor(has('recall-answer'), '无选项题的原答案输入框');
  const body = await bodyText();
  if (body.includes('氮气') || body.includes('氩气')) throw new Error('无选项题路径出现了氮气/氩气');
  await shot('p2-recall');
  return { hasAnswerInput: true };
});

await step('路径二：填写原答案 0.1 mol/L + 自己填写卡点', async () => {
  await setValue('recall-answer', '0.1 mol/L');
  await setValue('recall-basis', '用 c1V1 = c2V2 算的，2.0 × 10 = c2 × 250');
  const opts = await ev(`[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.textContent)`);
  if (!opts.some((t) => t.includes('体积单位'))) throw new Error(`稀释题步骤不对：${opts.join(' / ')}`);
  await setValue('recall-hardest', 'custom');
  await setValue('recall-hardest-note', '单位换算：mL 和 L 混用了');
  await click('recall-next');
  await waitFor(has('recap-next'), '核对页');
  const body = await bodyText();
  if (body.includes('氮气') || body.includes('氩气')) throw new Error('核对页出现氮气/氩气');
  return { stepOptions: opts };
});

await step('路径二：走到小结并核对原答案保留', async () => {
  await click('recap-next');
  await waitFor(has('ai-turn'), '追问');
  // 追问最多 3 条，逐条回答直到结束
  for (let i = 0; i < 4; i += 1) {
    const open = await ev(has('dialogue-input'));
    if (!open) break;
    await setValue('dialogue-input', i === 0 ? '用 c1V1 = c2V2' : i === 1 ? '应该是稀释后' : '没有');
    await click('dialogue-send');
    await sleep(250);
  }
  await waitFor(has('diag-concept'), '错因按钮');
  await click('diag-concept');
  await waitFor(has('summary-next'), '小结');
  const answer = await ev(text('summary-answer'));
  const stuck = await ev(text('summary-stuck'));
  const basis = await ev(text('summary-basis'));
  const practiceText = await ev(text('summary-practice'));
  const body = await bodyText();
  await shot('p2-summary');
  if (!answer.includes('0.1 mol/L')) throw new Error(`原答案丢失：${answer}`);
  if (!stuck.includes('单位换算')) throw new Error(`自定义卡点丢失：${stuck}`);
  if (!basis.includes('c1V1')) throw new Error(`原话丢失：${basis}`);
  if (body.includes('氮气') || body.includes('氩气')) throw new Error('小结页出现氮气/氩气');
  p2 = { answer, stuck, basis, practiceText };
  return p2;
});

/* 手机顶栏 */
await step('手机 390px 顶栏不挤、无溢出', async () => {
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await goto('#/');
  await waitFor(has('home-review-photo'), '首页');
  const info = await ev(`(() => {
    const header = document.querySelector('header');
    const nav = header.querySelector('nav');
    const visible = [...nav.querySelectorAll('button')].filter(b => b.offsetParent !== null).map(b => b.innerText.trim());
    return {
      visibleNav: visible,
      headerOverflow: header.scrollWidth > header.clientWidth + 1,
      pageOverflow: document.documentElement.scrollWidth > innerWidth + 1,
    };
  })()`);
  await shot('p3-mobile-header');
  if (info.headerOverflow) throw new Error('顶栏横向溢出');
  if (info.pageOverflow) throw new Error('页面横向溢出');
  if (info.visibleNav.length > 3) throw new Error(`手机顶栏按钮过多：${info.visibleNav.join(' / ')}`);
  return info;
});

fs.writeFileSync(path.join(SHOT_DIR, 'report.json'), JSON.stringify({ leak, p2, results }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
ws.close();
process.exit(failed.length ? 1 : 0);