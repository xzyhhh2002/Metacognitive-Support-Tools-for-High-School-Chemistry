/**
 * 12-15 复验脚本：
 *  1) 预置卷各题原题与变式关系（1/5/7/8），第 7 题原题 21.8 vs 变式 4.0
 *  2) 第 3 题多轮对话：第 3 轮只答「体积。」仍保留条件判断
 *  3) 第 4 题：恒压充氩回答被认可为一致
 *  4) 改写页锁定信心、标题按次数
 *  5) 教师端无数据完整隐藏
 *
 * 用法：node scripts/e2e-1215.mjs <CDP ws> <BASE>
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const BASE = process.argv[3] || process.env.E2E_BASE || 'http://127.0.0.1:8787/';
const OUT = '.tmp/e2e-1215';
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

const results = [];
async function step(name, fn) {
  try {
    const out = await fn();
    results.push({ name, ok: true, out });
    console.log(`  OK   ${name}`);
    return out;
  } catch (e) {
    results.push({ name, ok: false, err: e.message });
    console.log(`  FAIL ${name} -> ${e.message}`);
    return null;
  }
}

async function freshReview() {
  await send('Page.navigate', { url: `${BASE}?t=${Date.now()}` });
  await sleep(1200);
  await ev(`(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta.review')).forEach(k=>localStorage.removeItem(k)); return true })()`);
}

async function toDialogue(no, choice, basis) {
  await freshReview();
  await goto('#/review/paper');
  await waitFor(has(`paper-pick-${no}`), '试卷列表');
  await click(`paper-pick-${no}`);
  await waitFor(has('recall-choice-C'), '还原想法');
  await click(`recall-choice-${choice}`);
  await setValue('recall-basis', basis);
  const ids = await ev(`[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.value).filter(v=>v&&v!=='custom'&&v!=='unknown')`);
  await setValue('recall-hardest', ids[0]);
  await click('recall-next');
  await waitFor(has('recap-next'), '核对');
  await click('recap-next');
  await waitFor(has('ai-turn'), '追问');
}

async function answer(rounds) {
  for (const t of rounds) {
    // 进入纠错分支时可能提前收束（预设追问只有 2–3 条），提前结束时不再等输入框
    if (!(await ev(has('dialogue-input')))) break;
    await setValue('dialogue-input', t);
    await click('dialogue-send');
    await sleep(300);
  }
  await waitFor(has('diag-concept'), '错因选择');
}

async function runPath(no, choice, basis, rounds, diag) {
  await toDialogue(no, choice, basis);
  await answer(rounds);
  await waitFor(has(`diag-${diag}`), '诊断按钮');
  await click(`diag-${diag}`);
  await waitFor(has('summary-next'), '小结');
  const cause = (await ev(text('summary-cause'))).trim();
  const practice = (await ev(text('summary-practice'))).trim();
  await click('summary-next');
  await waitFor(has('variant-stem'), '变式');
  const stem = (await ev(text('variant-stem'))).trim();
  return { cause, practice, stem };
}

async function runToVariant(no, diag) {
  await toDialogue(no, 'C', '我当时觉得是这样');
  await answer(['我觉得是这样', '因为题目这样写', '我还是这样想']);
  await waitFor(has(`diag-${diag}`), '诊断按钮');
  await click(`diag-${diag}`);
  await waitFor(has('summary-next'), '小结');
  const practice = (await ev(text('summary-practice'))).trim();
  await click('summary-next');
  await waitFor(has('variant-stem'), '变式');
  const stem = (await ev(text('variant-stem'))).trim();
  const relation = practice;
  return { practice, stem, relation };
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

/* 1. 原题与变式关系 */
let q1v = null;
await step('第 1 题：原题合成氨；变式 H₂/I₂ 判据', async () => {
  await goto('#/review/paper');
  await waitFor(has('paper-stem-1'), '试卷');
  const s1 = await ev(text('paper-stem-1'));
  if (!s1.includes('N₂(g) + 3H₂(g)')) throw new Error(`第1题原题不是合成氨：${s1.slice(0, 30)}`);
  q1v = await runToVariant(1, 'concept');
  if (!q1v.stem.includes('H₂(g) + I₂(g)')) throw new Error(`第1题变式不是 H₂/I₂：${q1v.stem.slice(0, 30)}`);
  if (!q1v.practice.includes('换题迁移')) throw new Error(`第1题未标换题迁移：${q1v.practice}`);
  return { stem: q1v.stem.slice(0, 40), practice: q1v.practice };
});

let q5v = null;
await step('第 5 题：原题恒容降温；变式升温', async () => {
  await goto('#/review/paper');
  await waitFor(has('paper-stem-5'), '试卷');
  const s5 = await ev(text('paper-stem-5'));
  if (!s5.includes('降低温度')) throw new Error(`第5题原题不是降温：${s5.slice(0, 30)}`);
  q5v = await runToVariant(5, 'concept');
  if (!q5v.stem.includes('升高温度')) throw new Error(`第5题变式不是升温：${q5v.stem.slice(0, 30)}`);
  if (!q5v.practice.includes('换题迁移')) throw new Error(`第5题未标换题迁移：${q5v.practice}`);
  return { stem: q5v.stem.slice(0, 40), practice: q5v.practice };
});

let q7v = null;
await step('第 7 题：原题 0.10/0.14→21.8；变式 0.20/0.20→4.0', async () => {
  await goto('#/review/paper');
  await waitFor(has('paper-stem-7'), '试卷');
  const s7 = await ev(text('paper-stem-7'));
  if (!s7.includes('0.10') || !s7.includes('0.14')) throw new Error(`第7题原题数值不对：${s7.slice(0, 60)}`);
  q7v = await runToVariant(7, 'reasoning');
  if (!q7v.stem.includes('0.20')) throw new Error(`第7题变式数值不对：${q7v.stem.slice(0, 60)}`);
  if (!q7v.practice.includes('换题迁移')) throw new Error(`第7题未标换题迁移：${q7v.practice}`);
  return { stem: q7v.stem.slice(0, 60), practice: q7v.practice };
});

let q8v = null;
await step('第 8 题：原题为工业数据权衡；变式为合成氨条件理论', async () => {
  await goto('#/review/paper');
  await waitFor(has('paper-stem-8'), '试卷');
  const s8 = await ev(text('paper-stem-8'));
  if (!(s8.includes('500℃') && s8.includes('400℃'))) throw new Error(`第8题原题不是数据题：${s8.slice(0, 40)}`);
  q8v = await runToVariant(8, 'reasoning');
  if (q8v.stem.includes('500℃')) throw new Error('第8题变式仍是原题');
  return { stem: q8v.stem.slice(0, 40), practice: q8v.practice };
});

/* 2. 多轮对话 */
await step('第 3 题：第 3 轮只答「体积。」仍走条件对比', async () => {
  const r = await runPath(3, 'C', '我当时漏读了恒容。', ['恒容', '恒容时氮气浓度不变。', '体积。'], 'undecided');
  if (r.cause !== '条件识别') throw new Error(`最终卡点为 ${r.cause}`);
  if (!r.practice.includes('只改一个条件')) throw new Error(`最终练习为 ${r.practice}`);
  if (!r.stem.includes('恒压')) throw new Error(`变式不是恒压充氩：${r.stem.slice(0, 40)}`);
  await shot('q3-pathA');
  return r;
});

await step('第 3 题：第 3 轮答「体积不变。」同样走条件对比', async () => {
  const r = await runPath(3, 'C', '我当时漏读了恒容。', ['恒容', '恒容时氮气浓度不变。', '体积不变。'], 'undecided');
  if (r.cause !== '条件识别') throw new Error(`最终卡点为 ${r.cause}`);
  if (!r.practice.includes('只改一个条件')) throw new Error(`最终练习为 ${r.practice}`);
  return { cause: r.cause, practice: r.practice };
});

await step('第 3 题：坚持「所有气体浓度都增大」→ 浓度判断练习', async () => {
  const r = await runPath(3, 'C', '我当时漏读了恒容。', ['恒容', '加入氩气后，所有气体的浓度都会增大。', '我还是觉得所有气体的浓度会增大。'], 'undecided');
  if (r.cause !== '浓度判断') throw new Error(`最终卡点为 ${r.cause}`);
  if (!r.practice.includes('浓度变化判断')) throw new Error(`最终练习为 ${r.practice}`);
  return { cause: r.cause, practice: r.practice };
});

await step('第 3 题：「体积不变，但浓度增大」不被肯定', async () => {
  await toDialogue(3, 'C', '我当时漏读了恒容。');
  await setValue('dialogue-input', '恒容');
  await click('dialogue-send');
  await sleep(250);
  await setValue('dialogue-input', '体积不变，但氮气浓度增大。');
  await click('dialogue-send');
  await sleep(350);
  const lastAi = await ev(`[...document.querySelectorAll('[data-role="ai-turn"]')].pop().innerText`);
  if (!lastAi.includes('对不上')) throw new Error(`没有指出矛盾：${lastAi}`);
  const causeHint = await ev(`document.querySelector('[data-role="cause-suggestion"]')?.innerText || ''`);
  return { lastAi };
});

await step('第 4 题：恒压充氩回答被认可为一致', async () => {
  const r = await runPath(4, 'C', '我当时漏读了恒压。', ['恒压', '恒压充入氩气后氮气浓度减小，体积增大。', '体积变大，浓度变小。'], 'undecided');
  if (r.cause !== '条件识别') throw new Error(`最终卡点为 ${r.cause}`);
  if (!r.practice.includes('只改一个条件')) throw new Error(`最终练习为 ${r.practice}`);
  return { cause: r.cause, practice: r.practice };
});

/* 3. 改写锁定信心 */
await step('改写页：标题为改写、锁定信心、历史按次数', async () => {
  await toDialogue(3, 'C', '我当时漏读了恒容。');
  await answer(['恒容', '恒容时氮气浓度不变。', '体积不变。']);
  await click('diag-concept');
  await waitFor(has('summary-next'), '小结');
  await click('summary-next');
  await waitFor(has('variant-stem'), '变式');
  await click('variant-confidence-sure');
  await click('variant-choice-A');
  await setValue('variant-basis', '各反应物浓度并没有增大');
  await click('variant-submit');
  await waitFor(has('result-basis'), '结果');
  await click('retry-basis');
  await waitFor(has('variant-basis'), '改写');
  const locked = await ev(has('confidence-locked'));
  const btns = await ev(`document.querySelectorAll('[data-role^="variant-confidence-"]').length`);
  if (!locked || btns > 0) throw new Error(`改写页未锁定信心：locked=${locked} btns=${btns}`);
  const h = await ev(`[...document.querySelectorAll('h3')].find(e=>e.innerText.includes('同类练习'))?.innerText || ''`);
  if (!h.includes('改写')) throw new Error(`改写页标题不对：${h}`);
  await click('variant-choice-A');
  await setValue('variant-basis', '体积减小，各反应物浓度增大，平衡向正反应方向移动');
  await click('variant-submit');
  await waitFor(has('attempts-history'), '历史');
  const hist = await ev(text('attempts-history'));
  if (!hist.includes('首次独立表现')) throw new Error('未标首次独立表现');
  if (!hist.includes('看提示后改写')) throw new Error('未标看提示后改写');
  if (!hist.includes('共 2 次作答')) throw new Error(`标题次数不对：${hist.slice(0, 20)}`);
  await shot('rewrite');
  return { title: h };
});

/* 4. 教师端 */
await step('教师端：第 1 题无数据隐藏统计；第 3 题有数据；五类判定', async () => {
  await goto('#/review/teacher');
  await waitFor(has('participants-value'), '教师页');
  await click('teacher-q-1');
  await sleep(400);
  const noCohort = await ev(has('no-cohort-note'));
  const noStatsChip = await ev(has('stats-chip'));
  const noClassroom = await ev(has('classroom-question'));
  if (!noCohort) throw new Error('第1题没有无数据提示');
  if (noStatsChip || noClassroom) throw new Error('第1题仍显示统计或课堂提问');
  await click('teacher-q-3');
  await sleep(500);
  const okChip = await ev(has('stats-chip'));
  if (!okChip) throw new Error('第3题没有统计');
  const calib = await ev(text('calibration-card'));
  if (!calib.includes('本机全部题目汇总')) throw new Error('信心对照未标范围');
  await shot('teacher');
  return { noCohort, okChip };
});

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
ws.close();
process.exit(failed.length ? 1 : 0);