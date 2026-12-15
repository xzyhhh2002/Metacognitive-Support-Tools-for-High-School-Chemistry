/**
 * 三个线上问题的验收：
 *  1) 同一道压缩变式，三种理由 → 三种不同反馈（选项判分与理由分开）
 *  2) 盐酸稀释：明确写理由 vs 主动选「记不清」→ 收尾语不同
 *  3) 新会话直接打开第 4 题 → 题干自带反应方程式
 *  4) 教师统计复用同一判定规则（用 ?debug=1 的钩子交叉核对）
 *
 * 用法：node scripts/e2e-fix5.mjs <CDP ws>
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787/';
const SHOT = '.tmp/e2e-fix5';
if (!wsUrl) {
  console.error('缺少 CDP WebSocket 地址');
  process.exit(2);
}
fs.mkdirSync(SHOT, { recursive: true });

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
    await sleep(130);
  }
  throw new Error(`等待超时：${label}`);
}
async function click(role) {
  const ok = await ev(`(() => { const el=document.querySelector('[data-role="${role}"]'); if(!el) return false; el.click(); return true; })()`);
  if (!ok) throw new Error(`找不到可点击元素：${role}`);
  await sleep(150);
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
  await sleep(120);
}
async function goto(hashPath) {
  await send('Page.navigate', { url: `${BASE}${hashPath}` });
  await sleep(900);
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  if (r.result?.data) fs.writeFileSync(path.join(SHOT, `${name}.png`), Buffer.from(r.result.data, 'base64'));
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

/** 走完一次“压缩变式”：从氩气题进入，选 A，写指定理由 */
async function runPractice(basis) {
  // 清掉“当前复盘”，保证每次都是全新一份（否则会续做上一次已完成的结果）
  await goto('#/');
  await ev(`(() => { localStorage.removeItem('chem-meta.review.current.v1'); return true })()`);
  await goto('#/review/bank/eq-c7');
  await waitFor(has('recall-choice-C'), '还原想法');
  await click('recall-choice-C');
  await setValue('recall-basis', '压强增大，所以平衡右移');
  const stepIds = await ev(
    `[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.value).filter(v=>v&&v!=='custom'&&v!=='unknown')`,
  );
  await setValue('recall-hardest', stepIds[0]);
  await click('recall-next');
  await waitFor(has('recap-next'), '核对');
  await click('recap-next');
  await waitFor(has('ai-turn'), '追问');
  // 追问条数按分支而定，逐条答到结束
  for (let i = 0; i < 5; i += 1) {
    if (!(await ev(has('dialogue-input')))) break;
    await setValue('dialogue-input', i === 0 ? '氩气充进去压强变大了' : '恒容');
    await click('dialogue-send');
    await sleep(220);
  }
  await waitFor(has('diag-concept'), '追问结束');
  await click('diag-concept');
  await waitFor(has('summary-next'), '小结');
  await click('summary-next');
  await waitFor(has('variant-choice-A'), '练习页');
  await click('variant-choice-B');
  await setValue('variant-basis', basis);
  await click('variant-confidence-sure');
  await click('variant-submit');
  await waitFor(has('result-basis'), '结果');
  return {
    option: await ev(text('result-direction')),
    basis: await ev(text('result-basis')),
    recheck: await ev(has('basis-recheck')),
  };
}

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.navigate', { url: BASE });
await sleep(900);
await ev(`(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).forEach(k=>localStorage.removeItem(k)); return true })()`);

/* ---------- 1. 三种理由 ---------- */
const reasons = [
  ['参与反应的各气体浓度不变，平衡不移动', '增大'],
  ['各组分浓度增大，平衡正向移动', '并没有增大'],
  ['我只知道总压变大', '只知道总压'],
];
let tri = null;
await step('同一道恒容变式：三种理由得到三种反馈', async () => {
  tri = {};
  for (const [text, key] of reasons) {
    const r = await runPractice(text);
    tri[key] = r;
    if (key === '增大') {
      if (!r.basis.includes('一致') && !r.basis.includes('说清')) throw new Error(`正确理由应判“说清”，实际：${r.basis}`);
      if (r.recheck) throw new Error('正确理由不应提示再检查');
    }
    if (key === '并没有增大') {
      if (!r.basis.includes('事实相反')) throw new Error(`否定理由应判“事实相反”，实际：${r.basis}`);
      if (!r.recheck) throw new Error('否定理由应提示再检查一步');
      await shot('reason-opposite');
    }
    if (key === '只知道总压') {
      if (!r.basis.includes('依据不足') && !r.basis.includes('还缺')) {
        throw new Error(`模糊理由应判不足，实际：${r.basis}`);
      }
      if (!r.recheck) throw new Error('模糊理由应提示再检查一步');
    }
    if (!r.option.includes('选项：正确')) throw new Error(`选项判定应为正确：${r.option}`);
  }
  const labels = Object.values(tri).map((x) => x.basis);
  if (new Set(labels).size !== 3) throw new Error(`三种理由反馈没有区分：${labels.join(' | ')}`);
  return tri;
});

/* ---------- 2. 教师统计复用同一规则 ---------- */
await step('教师统计与判定规则一致（?debug=1 交叉核对）', async () => {
  await send('Page.navigate', { url: `${BASE}?debug=1#/review/teacher` });
  await sleep(1200);
  await waitFor(has('participants-value'), '教师页');
  const check = await ev(`(() => {
    const q = window.__chemMeta;
    if (!q) return { error: 'no hook' };
    const stats = q.cohortStats(3);
    const rows = q.cohortRows;
    // 用同一判定函数逐条重算，和教师页的数字对照（第 3 题的变式是压缩体积）
    const practice = q.practiceById('p-concentration-judge');
    const byRule = rows.filter((r) => q.judgePracticeBasis(practice, r.variantBasis).verdict === 'opposite').length;
    const negative = '压缩容器后，各反应物的浓度并没有增大';
    return {
      statsOpposite: stats.basisOpposite,
      byRule,
      negativeVerdict: q.judgePracticeBasis(practice, negative).verdict,
      clearVerdict: q.judgePracticeBasis(practice, '体积减小，各反应物浓度增大').verdict,
    };
  })()`);
  if (check.error) throw new Error(`调试钩子不可用：${check.error}`);
  if (check.statsOpposite !== check.byRule) {
    throw new Error(`教师统计相反数(${check.statsOpposite})与学生端规则(${check.byRule})不一致`);
  }
  if (check.negativeVerdict !== 'opposite') throw new Error(`否定句判定应为 opposite，实际 ${check.negativeVerdict}`);
  if (check.clearVerdict !== 'clear') throw new Error(`正确句判定应为 clear，实际 ${check.clearVerdict}`);
  return check;
});

/* ---------- 3. 第 4 题自带方程式 ---------- */
await step('新会话直接打开第 4 题，题干自带方程式', async () => {
  await ev(`(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).forEach(k=>localStorage.removeItem(k)); return true })()`);
  await goto('#/review/paper');
  await waitFor(has('paper-pick-4'), '试卷列表');
  const listStem = await ev(text('paper-stem-4'));
  if (!/N₂\(g\) \+ 3H₂\(g\) ⇌ 2NH₃\(g\)/.test(listStem)) throw new Error(`列表题干缺少方程式：${listStem}`);
  await click('paper-pick-4');
  await waitFor(has('review-stem'), '复盘页');
  const stem = await ev(text('review-stem'));
  if (stem.includes('同上')) throw new Error('题干仍含“同上”');
  if (!/N₂\(g\) \+ 3H₂\(g\) ⇌ 2NH₃\(g\)/.test(stem)) throw new Error(`复盘题干缺少方程式：${stem}`);
  if (!stem.includes('恒压')) throw new Error('题干缺少恒压条件');
  await shot('q4-stem');
  return { stem: stem.slice(0, 80) };
});

/* ---------- 4. 稀释题：明确理由 vs 记不清 ---------- */
const paper = {
  format: 'chem-meta-paper',
  version: 1,
  title: '盐酸稀释 · 单题',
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
const paperPath = path.join(SHOT, 'dilution.chempaper.json');
fs.writeFileSync(paperPath, JSON.stringify(paper, null, 2));

async function importDilution() {
  await goto('#/review/paper');
  await waitFor(has('paper-file-input'), '导入框');
  const b64 = fs.readFileSync(paperPath).toString('base64');
  await ev(`(() => {
    const b64=${JSON.stringify(b64)}; const bin=atob(b64); const arr=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);
    const dt=new DataTransfer(); dt.items.add(new File([arr],'d.json',{type:'application/json'}));
    const inp=document.querySelector('[data-role="paper-file-input"]'); inp.files=dt.files;
    inp.dispatchEvent(new Event('change',{bubbles:true})); return true;
  })()`);
  await waitFor(has('imported-pick-12'), '第 12 题');
  await click('imported-pick-12');
  await waitFor(has('recall-answer'), '原答案框');
}

async function finishDialogue() {
  for (let i = 0; i < 4; i += 1) {
    if (!(await ev(has('dialogue-input')))) break;
    await setValue('dialogue-input', i === 0 ? '用的 c1V1 = c2V2' : '应该是稀释后');
    await click('dialogue-send');
    await sleep(250);
  }
  await waitFor(has('diag-concept'), '错因按钮');
  const turns = await ev(`[...document.querySelectorAll('[data-role="ai-turn"]')].map(e=>e.innerText.trim())`);
  return turns;
}

let dilution = null;
await step('稀释题 A：明确写理由 → 收尾不能说“记不清”', async () => {
  await importDilution();
  await setValue('recall-answer', '0.1 mol/L');
  await setValue('recall-basis', '稀释前后溶质的物质的量不变');
  const stepIds = await ev(
    `[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.value).filter(v=>v&&v!=='custom'&&v!=='unknown')`,
  );
  await setValue('recall-hardest', stepIds[0]);
  await click('recall-next');
  await waitFor(has('recap-next'), '核对');
  await click('recap-next');
  await waitFor(has('ai-turn'), '追问');
  const turns = await finishDialogue();
  const last = turns[turns.length - 1] || '';
  if (last.includes('记不清')) throw new Error(`收尾仍说记不清：${last}`);
  dilution = { ...(dilution || {}), explicitLast: last };
  await shot('dilution-explicit-end');
  return { last };
});

await step('稀释题 B：主动选「记不清」→ 收尾用记不清那句', async () => {
  await ev(`(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).forEach(k=>localStorage.removeItem(k)); return true })()`);
  await importDilution();
  await setValue('recall-answer', '0.1 mol/L');
  // 学生主动点「记不清了」——这是唯一该出现“记不清”收尾的情形
  await click('recall-basis-unknown');
  const stepIds = await ev(
    `[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.value).filter(v=>v&&v!=='custom'&&v!=='unknown')`,
  );
  await setValue('recall-hardest', stepIds[0]);
  await click('recall-next');
  await waitFor(has('recap-next'), '核对');
  await click('recap-next');
  await waitFor(has('ai-turn'), '追问');
  const turns = await finishDialogue();
  const last = turns[turns.length - 1] || '';
  if (!last.includes('记不清')) throw new Error(`主动记不清时收尾应提记不清：${last}`);
  dilution = { ...(dilution || {}), unsureLast: last };
  await shot('dilution-unsure-end');
  return { last };
});

fs.writeFileSync(path.join(SHOT, 'report.json'), JSON.stringify({ tri, dilution, results }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
ws.close();
process.exit(failed.length ? 1 : 0);