/**
 * 「讲评后错题复盘」两遍验收脚本（CDP 驱动真实浏览器）。
 *
 * 用法：
 *   node scripts/e2e-review.mjs ws://127.0.0.1:9222/devtools/page/<ID>
 *
 * 一遍模拟“记住了正确选项、理由仍错”，一遍模拟“概念正确、原题漏读条件”，
 * 最后读取教师摘要，打印追问、变式证据与统计口径。
 */
const wsUrl = process.argv[2];
if (!wsUrl) {
  console.error('缺少 CDP WebSocket 地址');
  process.exit(2);
}

const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787/';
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
    throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  }
  return r.result?.result?.value;
}

async function waitFor(expression, label, timeout = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await evaluate(expression)) return true;
    await sleep(120);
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
  await sleep(150);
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
  await sleep(900);
}

async function aiTurns() {
  return evaluate(`[...document.querySelectorAll('[data-role="ai-turn"]')].map((e) => e.innerText.trim())`);
}

async function runScenario({ name, choice, basis, hardest, kc, step, answers, diagnosis, variantChoice, variantBasis }) {
  const rec = { name, probes: [], closing: '', diagnosis, variant: {} };

  await goto('#/review');
  await waitFor(has('recall-choice-C'), '自评页');

  await click(`recall-choice-${choice}`);
  await setValue('recall-basis', basis);
  await setValue('recall-hardest', hardest);
  await click('recall-next');

  await waitFor(has('recap-next'), '核对页');
  await click(`kc-${kc}`);
  await click(`step-${step}`);
  await click('recap-next');

  await waitFor(has('ai-turn'), '对话开始');
  rec.branch = (await evaluate(`document.body.innerText.match(/分支 [A-D][^\\n]*/)?.[0] || ''`)) || '';

  for (const answer of answers) {
    const before = (await aiTurns()).length;
    await setValue('dialogue-input', answer);
    await click('dialogue-send');
    await waitFor(
      `document.querySelectorAll('[data-role="ai-turn"]').length > ${before}`,
      `第 ${before} 轮追问`,
    );
  }

  const turns = await aiTurns();
  rec.probes = turns.slice(0, -1);
  rec.closing = turns[turns.length - 1] || '';

  await waitFor(has(`diag-${diagnosis}`), '诊断按钮');
  await click(`diag-${diagnosis}`);

  await waitFor(has('summary-next'), '小结');
  rec.summary = {
    basis: await evaluate(text('summary-basis')),
    stuck: await evaluate(text('summary-stuck')),
    practice: await evaluate(text('summary-practice')),
  };
  await click('summary-next');

  await waitFor(has('variant-submit'), '变式题');
  await click(`variant-choice-${variantChoice}`);
  await setValue('variant-basis', variantBasis);
  await click('variant-submit');

  await waitFor(has('result-direction'), '变式结果');
  rec.variant = {
    choice: variantChoice,
    basis: variantBasis,
    direction: await evaluate(text('result-direction')),
    basisFlag: await evaluate(text('result-basis')),
    original: await evaluate(text('result-original')),
  };
  return rec;
}

await send('Page.enable');
await send('Runtime.enable');

// 清空本机数据，保证每次验收都是干净的两条记录
await send('Page.navigate', { url: BASE });
await sleep(800);
await evaluate(
  `(() => { ['chem-meta.reviews.v1','chem-meta.sessions.v1','chem-meta.current.v1'].forEach((k) => localStorage.removeItem(k)); return true; })()`,
);

const run1 = await runScenario({
  name: '第一遍：记住正确选项，理由仍错',
  choice: 'C',
  basis: '压强增大，所以平衡右移',
  hardest: 's3',
  kc: 'eq-rate-vs-shift',
  step: 's2',
  answers: ['氩气充进去压强变大了', '恒容', '不会'],
  diagnosis: 'concept',
  variantChoice: 'A',
  variantBasis: '压强增大，平衡右移。',
});

// 第二遍：点“再走一遍”
await waitFor(has('restart'), '再走一遍按钮');
await click('restart');
await waitFor(has('recall-choice-C'), '新一轮自评');

const run2 = await runScenario({
  name: '第二遍：概念正确，原题漏读条件',
  choice: 'C',
  basis: '恒容下充入氩气，各组分浓度不变，平衡不移动；但我当时漏读了「恒容」',
  hardest: 's1',
  kc: 'eq-shift',
  step: 's1',
  answers: ['恒容', '先找容器条件是不是恒容', '列条件之前'],
  diagnosis: 'condition',
  variantChoice: 'A',
  variantBasis: '压缩体积后各组分浓度都增大，平衡向气体分子数减少的方向移动。',
});

// 教师摘要
await goto('#/review/teacher');
await waitFor(has('participants-value'), '教师摘要');

const teacher = {
  participants: await evaluate(text('participants-value')),
  participantsTotal: await evaluate(text('participants-total')),
  missed: await evaluate(text('missed-value')),
  missedTotal: await evaluate(text('missed-total')),
  keptWrong: await evaluate(text('kept-wrong-value')),
  keptWrongTotal: await evaluate(text('kept-wrong-total')),
  direction: await evaluate(text('direction-value')),
  directionTotal: await evaluate(text('direction-total')),
  question: await evaluate(text('classroom-question')),
  localRows: await evaluate(`document.querySelectorAll('[data-role="local-record"]').length`),
};

await click('toggle-quote');
teacher.quote = await evaluate(text('quote-text'));

const stored = await evaluate(
  `JSON.parse(localStorage.getItem('chem-meta.reviews.v1') || '[]').map((r) => ({
     id: r.id, stage: r.stage, branch: r.dialogue && r.dialogue.branch,
     diagnosis: r.diagnosis, choice: r.variant && r.variant.choice,
     direction: r.variant && r.variant.directionCorrect,
     explains: r.variant && r.variant.explainsConcentration,
   }))`,
);

console.log(JSON.stringify({ run1, run2, teacher, stored }, null, 2));

const problems = [];
for (const run of [run1, run2]) {
  for (const p of [...run.probes, run.closing]) {
    const n = (p.match(/？/g) || []).length;
    if (n > 1) problems.push(`${run.name} 有一条消息含 ${n} 个问句：${p}`);
  }
  if (!run.probes.length) problems.push(`${run.name} 没有记录到追问`);
}
if (!run1.branch.includes('分支 A')) problems.push(`第一遍分支不是 A：${run1.branch}`);
if (!run2.branch.includes('分支 B')) problems.push(`第二遍分支不是 B：${run2.branch}`);
if (!run1.variant.direction.includes('正确')) problems.push('第一遍变式方向应为正确');
if (!run1.variant.basisFlag.includes('还没说到')) problems.push('第一遍变式依据应判为“还没说到”');
if (!run2.variant.basisFlag.includes('说明清楚了')) problems.push('第二遍变式依据应判为“说明清楚了”');
if (Number(teacher.localRows) !== 2) problems.push(`本机记录应有 2 条，实际 ${teacher.localRows}`);

if (problems.length) {
  console.error('\n失败：\n- ' + problems.join('\n- '));
  ws.close();
  process.exit(1);
}
console.log('\n两遍验收通过：分支、追问、变式证据与教师摘要均符合预期。');
ws.close();
process.exit(0);