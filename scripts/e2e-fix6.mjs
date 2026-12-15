/**
 * 最后一轮教学准确性验收：
 *  1) 恒压变式：题干/解析/对照/教师提问的「恒温」与容器条件一致，且无 markdown 星号
 *  2) 教师汇总按“实际作答的变式与答案”判分：压缩体积选 A、恒压充氩选 B 都算对
 *  3) 首次独立作答与看提示后的改写分别留档，刷新 + 导出后仍在；教师端取首次
 *  4) 生产构建里不含调试钩子（由构建脚本另行检查）
 *
 * 用法：node scripts/e2e-fix6.mjs <CDP ws>
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787/';
const SHOT = '.tmp/e2e-fix6';
const DOWNLOAD = path.resolve('.tmp/downloads-fix6');
if (!wsUrl) {
  console.error('缺少 CDP WebSocket 地址');
  process.exit(2);
}
fs.mkdirSync(SHOT, { recursive: true });
fs.rmSync(DOWNLOAD, { recursive: true, force: true });
fs.mkdirSync(DOWNLOAD, { recursive: true });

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

async function waitFor(expr, label, timeout = 30000) {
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

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOAD }).catch(() => {});
await send('Page.navigate', { url: BASE });
await sleep(900);
await ev(`(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).forEach(k=>localStorage.removeItem(k)); return true })()`);

/* ---------- 1. 第 4 题：原题恒压，变式改为恒容对照 ---------- */
await step('第 4 题：原题恒压；变式为恒容对照，无 markdown 星号', async () => {
  await goto('#/review/paper');
  await waitFor(has('paper-pick-4'), '试卷列表');
  const listStem = await ev(text('paper-stem-4'));
  if (listStem.includes('**')) throw new Error('题干里残留 markdown 星号');
  await click('paper-pick-4');
  await waitFor(has('review-stem'), '复盘页');
  const stem = await ev(text('review-stem'));
  if (!stem.includes('一定温度下')) throw new Error('题干缺少「恒温」表述');
  if (!stem.includes('恒压')) throw new Error('题干缺少恒压条件');

  // 走到练习，检查变式题干与解析
  const stepIds = await ev(
    `[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.value).filter(v=>v&&v!=='custom'&&v!=='unknown')`,
  );
  await click('recall-choice-C');
  await setValue('recall-basis', '恒压下充入氩气体积变大，浓度变小，逆向移动');
  await setValue('recall-hardest', stepIds[0]);
  await click('recall-next');
  await waitFor(has('recap-next'), '核对');
  await click('recap-next');
  await waitFor(has('ai-turn'), '追问');
  for (let i = 0; i < 4; i += 1) {
    if (!(await ev(has('dialogue-input')))) break;
    await setValue('dialogue-input', '恒压时体积增大，浓度减小');
    await click('dialogue-send');
    await sleep(220);
  }
  await waitFor(has('diag-condition'), '错因');
  await click('diag-condition');
  await waitFor(has('summary-next'), '小结');
  await click('summary-next');
  await waitFor(has('variant-stem'), '练习页');
  const practiceStem = await ev(text('variant-stem'));
  if (practiceStem.includes('**')) throw new Error('练习题干残留 markdown 星号');
  if (!practiceStem.includes('恒容')) throw new Error('第4题变式应为恒容对照');
  if (!practiceStem.includes('一定温度下')) throw new Error('练习题干缺少恒温');
  await shot('q4-practice');
  return { stem: stem.slice(0, 60), practiceStem: practiceStem.slice(0, 60) };
});

/* ---------- 2. 两条正确作答都按各自变式判分 ---------- */
let twoRecords = null;
await step('两条正确作答（压缩体积 A / 恒容充氩 C）都记为选项正确', async () => {
  // 记录一：第 3 题 → 坚持浓度增大 → 系统建议浓度判断 → 压缩体积 → A
  await goto('#/');
  await goto('#/review/paper');
  await waitFor(has('paper-pick-3'), '试卷列表');
  await click('paper-pick-3');
  await waitFor(has('recall-choice-C'), '还原');
  await click('recall-choice-C');
  await setValue('recall-basis', '压强增大，所以平衡右移');
  const s3 = await ev(
    `[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.value).filter(v=>v&&v!=='custom'&&v!=='unknown')`,
  );
  await setValue('recall-hardest', s3[0]);
  await click('recall-next');
  await waitFor(has('recap-next'), '核对');
  await click('recap-next');
  await waitFor(has('ai-turn'), '追问');
  for (let i = 0; i < 3; i += 1) {
    if (!(await ev(has('dialogue-input')))) break;
    await setValue('dialogue-input', '加入氩气后，所有气体的浓度都会增大。');
    await click('dialogue-send');
    await sleep(200);
  }
  await waitFor(has('diag-undecided'), '错因');
  await click('diag-undecided');
  await waitFor(has('summary-next'), '小结');
  await click('summary-next');
  await waitFor(has('variant-choice-A'), '练习');
  await click('variant-choice-A');
  await setValue('variant-basis', '体积减半后各组分浓度都增大，平衡向气体分子数减少的方向移动。');
  await click('variant-confidence-sure');
  await click('variant-submit');
  await waitFor(has('result-basis'), '结果一');
  const r1 = { option: await ev(text('result-direction')), basis: await ev(text('result-basis')) };

  // 记录二：第 4 题 → 变式为恒容充氩 → C
  await goto('#/');
  await goto('#/review/paper');
  await waitFor(has('paper-pick-4'), '试卷列表');
  await click('paper-pick-4');
  await waitFor(has('recall-choice-C'), '还原二');
  await click('recall-choice-C');
  await setValue('recall-basis', '漏读了「恒压」，按恒容处理');
  const s4 = await ev(
    `[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.value).filter(v=>v&&v!=='custom'&&v!=='unknown')`,
  );
  await setValue('recall-hardest', s4[0]);
  await click('recall-next');
  await waitFor(has('recap-next'), '核对二');
  await click('recap-next');
  await waitFor(has('ai-turn'), '追问二');
  for (let i = 0; i < 4; i += 1) {
    if (!(await ev(has('dialogue-input')))) break;
    await setValue('dialogue-input', '恒压');
    await click('dialogue-send');
    await sleep(200);
  }
  await waitFor(has('diag-condition'), '错因二');
  await click('diag-condition');
  await waitFor(has('summary-next'), '小结二');
  await click('summary-next');
  await waitFor(has('variant-choice-C'), '练习二');
  await click('variant-choice-C');
  await setValue('variant-basis', '恒容时体积不变，参与反应气体的浓度不变，平衡不移动。');
  await click('variant-confidence-sure');
  await click('variant-submit');
  await waitFor(has('result-basis'), '结果二');
  const r2 = { option: await ev(text('result-direction')), basis: await ev(text('result-basis')) };

  if (!r1.option.includes('正确')) throw new Error(`压缩体积 A 应判正确：${r1.option}`);
  if (!r2.option.includes('正确')) throw new Error(`恒容充氩 C 应判正确：${r2.option}`);
  twoRecords = { r1, r2 };
  await shot('two-correct');
  return twoRecords;
});

/* ---------- 3. 教师汇总：按答案判定 + 理由分档 + 同一错误需两侧证据 ---------- */
await step('教师汇总：第 3/4 题的正确答案分别是 A / C', async () => {
  await send('Page.navigate', { url: `${BASE}?debug=1#/review/teacher` });
  await sleep(1200);
  await waitFor(has('participants-value'), '教师页');
  const check = await ev(`(() => {
    const q = window.__chemMeta;
    if (!q) return { error: 'no hook' };
    const s3 = q.cohortStats(3);
    const s4 = q.cohortStats(4);
    return {
      q3: { answer: s3.correctChoice, optionCorrect: s3.optionCorrect, participants: s3.participants,
            opposite: s3.basisOpposite, incomplete: s3.basisIncomplete, uncertain: s3.basisUncertain, clear: s3.basisClear, sameWrong: s3.sameWrongBoth },
      q4: { answer: s4.correctChoice, optionCorrect: s4.optionCorrect, participants: s4.participants,
            opposite: s4.basisOpposite, incomplete: s4.basisIncomplete, uncertain: s4.basisUncertain, clear: s4.basisClear, sameWrong: s4.sameWrongBoth },
    };
  })()`);

  if (check.error) {
    // 生产构建里刻意不含调试钩子：改用界面上的数字核对
    if (process.env.EXPECT_HOOKS === '0') {
      const ui = await ev(`(() => ({
        chip3: (document.querySelector('[data-role="stats-chip"]')||{}).innerText || '',
        option: (document.querySelector('[data-role="option-correct-value"]')||{}).innerText || '',
        total: (document.querySelector('[data-role="option-correct-total"]')||{}).innerText || '',
        sameWrong: (document.querySelector('[data-role="same-wrong"]')||{}).innerText || '',
      }))()`);
      if (!ui.chip3.includes('22 人参与')) throw new Error(`第 3 题参与人数不对：${ui.chip3}`);
      if (Number(ui.total) !== 22) throw new Error(`分母应为 22，实际 ${ui.total}`);
      return { mode: 'production-ui', ui };
    }
    throw new Error(`钩子不可用：${check.error}`);
  }

  if (check.q3.answer !== 'A' || check.q4.answer !== 'C') throw new Error(`答案映射不对：${JSON.stringify(check)}`);
  for (const [label, s] of [['第 3 题', check.q3], ['第 4 题', check.q4]]) {
    const sum = s.opposite + s.incomplete + s.uncertain + s.clear;
    if (sum !== s.participants) throw new Error(`${label}理由分档之和不等于参与人数：${JSON.stringify(s)}`);
  }
  return check;
});

await step('教师页展示：本机两条记录首次选项都是正确，且答案标签随题切换', async () => {
  await click('toggle-method');
  await sleep(200);
  const panel = await bodyText();
  if (!panel.includes('按本题实际做的变式')) throw new Error('口径里没有说明按本题变式判定');
  const rows = await ev(`[...document.querySelectorAll('[data-role^="local-choice-"]')].map(e=>e.innerText.trim())`);
  if (rows.length !== 2) throw new Error(`本机记录应为 2 条，实际 ${rows.length}`);
  if (rows.some((r) => !r.includes('正确'))) throw new Error(`存在未被判为正确的记录：${rows.join(' | ')}`);
  await click('teacher-q-4');
  await sleep(400);
  const label = await ev(`(document.querySelector('[data-role="option-correct-value"]')||{}).innerText || ''`);
  const chip = await ev(text('variant-chip'));
  if (!chip.includes('选 C')) throw new Error(`第 4 题变式标签没写答案 C：${chip}`);
  await shot('teacher-q4');
  return { rows, chip, optionCorrect: label };
});

/* ---------- 4. 两次作答留档 ---------- */
let attempts = null;
await step('首次写“浓度没有增大”→ 看提示 → 改成“浓度增大”，两版都保留', async () => {
  await goto('#/');
  await goto('#/review/bank/eq-c7');
  await waitFor(has('recall-choice-C'), '还原');
  await click('recall-choice-C');
  await setValue('recall-basis', '压强增大，所以平衡右移');
  const ids = await ev(
    `[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.value).filter(v=>v&&v!=='custom'&&v!=='unknown')`,
  );
  await setValue('recall-hardest', ids[0]);
  await click('recall-next');
  await waitFor(has('recap-next'), '核对');
  await click('recap-next');
  await waitFor(has('ai-turn'), '追问');
  for (let i = 0; i < 4; i += 1) {
    if (!(await ev(has('dialogue-input')))) break;
    await setValue('dialogue-input', '氩气充进去压强变大了');
    await click('dialogue-send');
    await sleep(200);
  }
  await waitFor(has('diag-concept'), '错因');
  await click('diag-concept');
  await waitFor(has('summary-next'), '小结');
  await click('summary-next');
  await waitFor(has('variant-choice-B'), '练习');

  // 第一次：独立作答，写错（第 3 题 concept 变式为恒容充氦，正确答案 B）
  await click('variant-choice-B');
  await setValue('variant-basis', '压缩后各反应物浓度没有增大');
  await click('variant-confidence-sure');
  await click('variant-submit');
  await waitFor(has('result-basis'), '第一次结果');
  const first = { option: await ev(text('result-direction')), basis: await ev(text('result-basis')) };
  if (!first.basis.includes('事实相反')) throw new Error(`首次应判“事实相反”：${first.basis}`);
  if (!(await ev(has('basis-recheck')))) throw new Error('首次应出现“再检查一步”');

  // 看提示 → 改写
  await click('retry-basis');
  await waitFor(has('variant-basis'), '改写页');
  await click('variant-choice-B');
  await setValue('variant-basis', '参与反应的各气体浓度不变，平衡不移动');
  await click('variant-submit');
  await waitFor(has('result-basis'), '第二次结果');
  const second = { option: await ev(text('result-direction')), basis: await ev(text('result-basis')) };

  await waitFor(has('attempts-history'), '两次作答卡片');
  const history = await ev(text('attempts-history'));
  if (!history.includes('压缩后各反应物浓度没有增大')) throw new Error('历史里缺少第一次原话');
  if (!history.includes('参与反应的各气体浓度不变')) throw new Error('历史里缺少第二次原话');
  await shot('attempts-before-reload');

  // 刷新
  await send('Page.reload', { ignoreCache: false });
  await sleep(1500);
  await waitFor(has('attempts-history'), '刷新后仍有两版');
  const afterReload = await ev(text('attempts-history'));
  if (!afterReload.includes('压缩后各反应物浓度没有增大') || !afterReload.includes('参与反应的各气体浓度不变')) {
    throw new Error('刷新后两版原话丢失');
  }

  // 导出 JSON
  const stored = await ev(`(() => {
    const list = JSON.parse(localStorage.getItem('chem-meta.reviews.v1') || '[]');
    const r = list.find((x) => (x.practiceAttempts || []).length > 1);
    return r ? { attempts: r.practiceAttempts.length, first: r.practiceAttempts[0].basisVerdict, second: r.practiceAttempts[1].basisVerdict, firstAfterHint: r.practiceAttempts[0].afterHint, secondAfterHint: r.practiceAttempts[1].afterHint } : null;
  })()`);
  if (!stored) throw new Error('localStorage 里找不到两次作答');
  if (stored.attempts !== 2) throw new Error(`应有 2 次作答，实际 ${stored.attempts}`);
  if (stored.firstAfterHint !== false || stored.secondAfterHint !== true) throw new Error('afterHint 标记不对');
  attempts = { first, second, stored };
  return attempts;
});

await step('教师端取首次提交（依据不足/相反），不是改写后的结果', async () => {
  await goto('#/review/teacher');
  await waitFor(has('participants-value'), '教师页');
  const rows = await ev(`[...document.querySelectorAll('[data-role^="local-basis-"]')].map(e=>e.innerText.trim())`);
  if (!rows.some((r) => r.includes('相反'))) throw new Error(`本机记录没体现首次的“与事实相反”：${rows.join(' | ')}`);
  await shot('teacher-local');
  return { rows };
});

fs.writeFileSync(path.join(SHOT, 'report.json'), JSON.stringify({ twoRecords, attempts, results }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
ws.close();
process.exit(failed.length ? 1 : 0);