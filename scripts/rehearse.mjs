/**
 * 3 分钟演示彩排：按最终脚本顺序实际走一遍，记录每段真实耗时。
 *
 * 段落：
 *   A 0:00–0:30  原题 + 校对一处识别结果
 *   B 0:30–1:40  学生选 C、理由“压强变大所以右移”→ 一次追问 → 独立完成变式 → 对比两句话
 *   C 1:40–2:10  第二条记录：同样选 C、自报漏读“恒容”→ 另一种练习
 *   D 2:10–3:00  模拟班级摘要 + 次日课堂提问
 *
 * 用法：node scripts/rehearse.mjs <CDP ws> <图片路径>
 */
import fs from 'node:fs';

const wsUrl = process.argv[2];
const IMG = process.argv[3] || '.tmp/test-photo/question-a.png';
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787/';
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
async function waitFor(expr, label, timeout = 240000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await ev(expr)) return Date.now() - t0;
    await sleep(120);
  }
  throw new Error(`超时：${label}`);
}
async function click(role) {
  const ok = await ev(`(() => { const el=document.querySelector('[data-role="${role}"]'); if(!el) return false; el.click(); return true; })()`);
  if (!ok) throw new Error(`找不到：${role}`);
  await sleep(140);
}
async function setValue(role, v) {
  await ev(`(() => {
    const el = document.querySelector('[data-role="${role}"]');
    const p = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype
      : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(p, 'value').set.call(el, ${JSON.stringify(v)});
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    return true;
  })()`);
  await sleep(110);
}

const marks = [];
let last = Date.now();
const mark = (name) => {
  const now = Date.now();
  marks.push({ name, ms: now - last });
  last = now;
};

await send('Page.enable');
await send('Runtime.enable');
// 必须先落到站点上才能访问 localStorage（about:blank 会抛 SecurityError）
await send('Page.navigate', { url: BASE });
await sleep(900);
await ev(
  `(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).forEach(k=>localStorage.removeItem(k)); return true })()`,
);
await sleep(300);

/* ---- 预热（演示前会做，不计入 3 分钟）---- */
await send('Page.navigate', { url: `${BASE}#/review/upload` });
await waitFor(has('file-input'), '上传页');
const warmStart = Date.now();
const b64 = fs.readFileSync(IMG).toString('base64');
await ev(`(() => {
  const b64=${JSON.stringify(b64)}; const bin=atob(b64); const arr=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);
  const dt=new DataTransfer(); dt.items.add(new File([arr],'r.png',{type:'image/png'}));
  const inp=document.querySelector('[data-role="file-input"]'); inp.files=dt.files;
  inp.dispatchEvent(new Event('change',{bubbles:true})); return true;
})()`);
await waitFor(has('ocr-stem'), '识别完成（预热）', 240000);
const warmMs = Date.now() - warmStart;
await click('confirm-question');

/* ---- A 段：原题 + 校对一处 ---- */
await waitFor(has('review-stem'), '复盘页');
mark('A0 打开原题');
await click('toggle-image');
await waitFor(has('subject-image'), '展开原图');
mark('A1 展开原图');
await click('ocr-stem').catch(() => {});
const stemLen = await ev(`(document.querySelector('[data-role="review-stem"]')||{}).innerText||''`);
mark('A2 校对一处（读题干）');

/* ---- B 段：选 C + 理由 + 一次追问 + 变式 ---- */
await waitFor(has('recall-basis'), '还原想法');
await click('recall-choice-C');
await setValue('recall-basis', '压强增大，所以平衡右移');
await setValue('recall-hardest', 's3');
await click('recall-next');
mark('B1 填完原话');

await waitFor(has('recap-next'), '核对考点');
await click('kc-eq-rate-vs-shift');
await click('step-s2');
await click('recap-next');
await waitFor(has('ai-turn'), '追问开始');
const firstProbe = await ev(`(document.querySelectorAll('[data-role="ai-turn"]')[0]||{}).innerText||''`);
mark('B2 第一条追问出现');

await setValue('dialogue-input', '氩气充进去压强变大了');
await click('dialogue-send');
await waitFor(`document.querySelectorAll('[data-role="ai-turn"]').length > 1`, '第二轮追问');
mark('B3 学生回答 + 第二轮追问');

await setValue('dialogue-input', '恒容');
await click('dialogue-send');
await setValue('dialogue-input', '不会');
await click('dialogue-send');
await waitFor(has('diag-concept'), '错因按钮');
await click('diag-concept');
mark('B4 追问结束 + 自判错因');

await waitFor(has('summary-next'), '小结');
const practiceName = (await ev(text('summary-practice'))).split('：')[0];
await click('summary-next');
await waitFor(has('variant-stem'), '变式题');
mark('B5 拿到变式题');

await click('variant-choice-A');
await setValue('variant-basis', '体积减半后各组分浓度都增大，平衡向气体分子数减小的方向移动。');
await click('variant-submit');
await waitFor(has('result-direction'), '变式结果');
const afterText = await ev(text('result-variant'));
const beforeText = await ev(text('result-original'));
mark('B6 学生独立完成变式 + 对比两句理由');

/* ---- C 段：第二条记录（漏读恒容）---- */
await send('Page.navigate', { url: `${BASE}#/review/paper` });
await sleep(700);
await waitFor(has('paper-pick-3'), '试卷列表');
await click('paper-pick-3');
await waitFor(has('recall-basis'), '第二条记录');
await click('recall-choice-C');
await setValue('recall-basis', '恒容下充入氩气各组分浓度不变，平衡不移动；但我当时漏读了「恒容」');
await setValue('recall-hardest', 's1');
await click('recall-next');
await waitFor(has('recap-next'), '核对');
await click('kc-eq-shift');
await click('step-s1');
await click('recap-next');
await waitFor(has('ai-turn'), '追问');
const secondProbe = await ev(`(document.querySelectorAll('[data-role="ai-turn"]')[0]||{}).innerText||''`);
await setValue('dialogue-input', '恒容');
await click('dialogue-send');
await setValue('dialogue-input', '先找容器条件是不是恒容');
await click('dialogue-send');
await setValue('dialogue-input', '列条件之前');
await click('dialogue-send');
await waitFor(has('diag-condition'), '错因');
await click('diag-condition');
await waitFor(has('summary-next'), '小结');
const secondPractice = (await ev(text('summary-practice'))).split('：')[0];
mark('C1 第二条记录拿到另一种练习');

/* ---- D 段：教师摘要 ---- */
await send('Page.navigate', { url: `${BASE}#/review/teacher` });
await waitFor(has('participants-value'), '教师摘要');
const participants = await ev(text('participants-value'));
const missed = await ev(text('missed-value'));
const missedTotal = await ev(text('missed-total'));
await click('toggle-quote');
const quote = await ev(text('quote-text'));
const question = await ev(text('classroom-question'));
mark('D1 摘要与课堂提问');

const totalMs = marks.reduce((n, m) => n + m.ms, 0);
const out = {
  warmupMs: warmMs,
  segments: marks,
  totalMs,
  totalSec: Math.round(totalMs / 100) / 10,
  evidence: {
    firstProbe,
    practiceName,
    beforeText,
    afterText,
    secondProbe,
    secondPractice,
    teacher: { participants, missed, missedTotal, quote, question },
    stemLength: stemLen.length,
  },
};
fs.mkdirSync('.tmp/rehearsal', { recursive: true });
fs.writeFileSync('.tmp/rehearsal/report.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
ws.close();
process.exit(0);