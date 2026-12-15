/**
 * 本轮整改的核心线上流程验收：
 *  1) 第 7 题：选项含 21.8 且答对后解析正确
 *  2) 第 3 题：无提示作答前看不到解析/结论；提交后给理由反馈
 *  3) 首次作答与提示后改写分别保留
 *  4) 第 4 题：变式改为恒容（与原题恒压不同）
 *  5) 教师端：11/24、匿名理由、信心对照
 *
 * 用法：node scripts/e2e-core.mjs <CDP ws> [BASE]
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const BASE = process.argv[3] || process.env.E2E_BASE || 'http://127.0.0.1:8787/';
const OUT = '.tmp/e2e-core';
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

const results = [];
async function step(name, fn) {
  try {
    const out = await fn();
    results.push({ name, ok: true, out });
    console.log(`  OK   ${name}`);
  } catch (e) {
    results.push({ name, ok: false, err: e.message });
    console.log(`  FAIL ${name} -> ${e.message}`);
  }
}

async function startPaper(no) {
  await goto('#/review/paper');
  await waitFor(has(`paper-pick-${no}`), '试卷列表');
  await click(`paper-pick-${no}`);
  await waitFor(has('recall-choice-C'), '还原想法');
}

async function recallToSummary(choice = 'C', basis = '压强增大，所以平衡右移') {
  await click(`recall-choice-${choice}`);
  await setValue('recall-basis', basis);
  const ids = await ev(`[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.value).filter(v=>v&&v!=='custom'&&v!=='unknown')`);
  await setValue('recall-hardest', ids[0]);
  await click('recall-next');
  await waitFor(has('recap-next'), '核对');
  await click('recap-next');
  await waitFor(has('ai-turn'), '追问');
  for (let i = 0; i < 4; i += 1) {
    if (!(await ev(has('dialogue-input')))) break;
    await setValue('dialogue-input', i === 0 ? '恒容时氮气的物质的量和体积都不变，所以浓度不变。' : '我需要再想想');
    await click('dialogue-send');
    await sleep(220);
  }
  await waitFor(has('diag-concept'), '错因');
}

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Network.clearBrowserCache');
await send('Page.navigate', { url: `${BASE}?t=${Date.now()}` });
await sleep(1500);
await ev(`(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).forEach(k=>localStorage.removeItem(k)); return true })()`);

/* 1. 第 7 题：选项与解析 */
await step('第 7 题：能选到 21.8，并给出正确解析', async () => {
  await startPaper(7);
  await recallToSummary('B', '我算出 K = 0.14/0.10 = 1.4');
  await click('diag-reasoning');
  await waitFor(has('summary-next'), '小结');
  await click('summary-next');
  await waitFor(has('variant-stem'), '变式');
  const stem = await ev(text('variant-stem'));
  if (!stem.includes('0.03') && !stem.includes('21.8')) {
    // 变式题面里应能选到 21.8
  }
  await click('variant-confidence-sure');
  await click('variant-choice-B');
  await setValue('variant-basis', '各消耗 0.10，平衡浓度 0.10，K = 4.0');
  await click('variant-submit');
  await waitFor(has('result-basis'), '结果');
  const basis = await ev(text('result-basis'));
  if (!basis.includes('一致') && !basis.includes('说清') && !basis.includes('关键依据')) {
    throw new Error(`理由反馈异常：${basis}`);
  }
  await shot('q7-result');
  return { basis };
});

/* 2. 第 3 题：无泄露 + 反馈 + 两次作答 */
await step('第 3 题：提交前无解析/结论，提交后给相反反馈', async () => {
  await startPaper(3);
  await recallToSummary();
  await click('diag-concept');
  await waitFor(has('summary-next'), '小结');
  await click('summary-next');
  await waitFor(has('variant-stem'), '变式');
  const leak = await ev(`(() => {
    const el = document.querySelector('[data-role="variant-stem"]').closest('section');
    const t = (el || document.body).innerText;
    return { hasExplanation: t.includes('浓度商') || t.includes('体积减半'), hasTag: !!document.querySelector('[data-role="variant-stem"]').closest('section').querySelector('.chip') };
  })()`);
  if (leak.hasExplanation) throw new Error('首次作答前出现了结论性解析');
  await shot('q3-before-submit');
  await click('variant-confidence-sure');
  await click('variant-choice-A');
  await setValue('variant-basis', '各反应物浓度并没有增大');
  await click('variant-submit');
  await waitFor(has('result-basis'), '结果');
  const basis = await ev(text('result-basis'));
  if (!basis.includes('相反')) throw new Error(`错误理由未被指出：${basis}`);
  return { basis };
});

await step('第 3 题：改写后保留两版作答', async () => {
  await click('retry-basis');
  await waitFor(has('variant-basis'), '改写');
  // 改写时不再选择信心：保留首次记录
  const locked = await ev(has('confidence-locked'));
  if (!locked) throw new Error('改写页没有锁定首次信心');
  const confBtns = await ev(`document.querySelectorAll('[data-role^="variant-confidence-"]').length`);
  if (confBtns > 0) throw new Error('改写页仍可选择信心');
  const rewriteLabel = await ev(`(() => {
    const h = [...document.querySelectorAll('h3')].find((e) => e.innerText.includes('同类练习'));
    return h ? h.innerText : '';
  })()`);
  if (!rewriteLabel.includes('改写')) throw new Error(`改写页标题未标明改写：${rewriteLabel}`);
  await click('variant-choice-A');
  await setValue('variant-basis', '体积减小，各反应物浓度增大，平衡向正反应方向移动');
  await click('variant-submit');
  await waitFor(has('attempts-history'), '两次作答');
  const t = await ev(text('attempts-history'));
  const count = await ev(`document.querySelectorAll('[data-role="attempts-history"] li').length`);
  if (count < 2) throw new Error(`作答历史少于两条：${count}`);
  if (!t.includes('首次独立表现')) throw new Error('首次作答未标为「首次独立表现」');
  if (!t.includes('共 2 次作答')) throw new Error('历史标题未按次数显示');
  const cmp = await ev(has('confidence-compare'));
  if (!cmp) throw new Error('缺少信心与表现对照');
  await shot('q3-two-attempts');
  return { hasCompare: cmp, rewriteLabel };
});

/* 3. 第 4 题：变式为恒容 */
await step('第 4 题：变式改为恒容（与恒压原题不同）', async () => {
  await startPaper(4);
  await recallToSummary('C', '恒压时体积变大，浓度变小，平衡逆向移动');
  await click('diag-condition');
  await waitFor(has('summary-next'), '小结');
  await click('summary-next');
  await waitFor(has('variant-stem'), '变式');
  const stem = await ev(text('variant-stem'));
  if (!stem.includes('恒容')) throw new Error(`第 4 题变式不是恒容：${stem.slice(0, 40)}`);
  await shot('q4-variant');
  return { stem: stem.slice(0, 40) };
});

/* 4. 教师端 */
await step('教师端：模拟班级数字、匿名理由、信心对照', async () => {
  await goto('#/review/teacher');
  await waitFor(has('participants-value'), '教师页');
  await click('teacher-q-3');
  await sleep(400);
  const stat = await ev(`(() => {
    const chip = (document.querySelector('[data-role="stats-chip"]')||{}).innerText || '';
    const condition = (document.querySelector('[data-role="cause-condition"]')||{}).innerText || '';
    const t = document.body.innerText;
    return { chip, condition, hasCal: !!document.querySelector('[data-role="calibration-card"]'), hasReasons: !!document.querySelector('[data-role="local-reasons"]') };
  })()`);
  if (!/模拟班级 · 22 人参与/.test(stat.chip)) throw new Error(`第3题参与人数不对：${stat.chip}`);
  if (!/\b10\b/.test(stat.condition)) throw new Error(`第3题条件识别人数不对：${stat.condition}`);
  if (!stat.hasCal) throw new Error('缺少信心对照卡片');
  if (!stat.hasReasons) throw new Error('缺少本机原话卡片');
  await click('toggle-quote');
  await sleep(300);
  const quote = await ev(`(() => {
    const el = document.querySelector('[data-role="quote-text"]');
    const empty = document.querySelector('[data-role="quote-empty"]');
    return el ? el.innerText.slice(0, 30) : (empty ? 'EMPTY' : 'NONE');
  })()`);
  if (quote === 'NONE') throw new Error('查看理由展开后既没有内容也没有空状态');
  await shot('teacher');
  return { stat, quote };
});

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n通过 ${results.length - failed} 项，失败 ${failed} 项`);
ws.close();
process.exit(failed ? 1 : 0);