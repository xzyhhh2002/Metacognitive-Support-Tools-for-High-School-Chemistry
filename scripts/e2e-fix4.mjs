/**
 * 本轮验收：四页信息层级 + 两个逻辑修复。
 *
 * 路径：导入无选项盐酸稀释题 → 原答案 0.1 mol/L + 理由「稀释前后溶质的物质的量不变」
 *      → 知识点应为稀释相关（不含平衡常数/勒夏特列）→ 追问应承接原话 → 走到小结。
 *
 * 用法：node scripts/e2e-fix4.mjs <CDP ws>
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787/';
const SHOT = '.tmp/e2e-fix4';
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
const body = () => ev('document.body.innerText');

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
  if (r.result?.data) fs.writeFileSync(path.join(SHOT, `${name}.png`), Buffer.from(r.result.data, 'base64'));
}
async function viewport(w, h) {
  await send('Emulation.setDeviceMetricsOverride', {
    width: w,
    height: h,
    deviceScaleFactor: w < 500 ? 2 : 1,
    mobile: w < 500,
  });
  await sleep(350);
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
await sleep(900);
await ev(`(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).forEach(k=>localStorage.removeItem(k)); return true })()`);

/* ---------- 四页：桌面 + 手机截图 ---------- */
const pages = [
  ['home', '#/', 'home-review-photo'],
  ['upload', '#/review/upload', 'take-photo'],
  ['paper', '#/review/paper', 'paper-pick-3'],
  ['teacher', '#/review/teacher', 'participants-value'],
];

await step('四页截图（桌面 + 390）', async () => {
  const info = {};
  for (const [name, hash, role] of pages) {
    await viewport(1280, 900);
    await goto(hash);
    await waitFor(has(role), `${name} 桌面`);
    await shot(`${name}-desktop`);
    await viewport(390, 844);
    await goto(hash);
    await waitFor(has(role), `${name} 手机`);
    const overflow = await ev('document.documentElement.scrollWidth > innerWidth + 1');
    if (overflow) throw new Error(`${name} 手机横向溢出`);
    await shot(`${name}-mobile`);
    info[name] = { overflow };
  }
  await viewport(1280, 900);
  return info;
});

await step('试卷页：图例在第一题前、题号旁只有符号', async () => {
  await viewport(1280, 900);
  await goto('#/review/paper');
  await waitFor(has('paper-legend'), '图例');
  const legendPos = await ev(`(() => {
    const legend = document.querySelector('[data-role="paper-legend"]');
    const firstCard = document.querySelector('[data-role="paper-no-1"]');
    return legend.getBoundingClientRect().top < firstCard.getBoundingClientRect().top;
  })()`);
  if (!legendPos) throw new Error('图例没有在第一题之前');
  const symbols = await ev(`[1,2,3,4,5,6,7,8].map(n => {
    const el = document.querySelector('[data-role="paper-status-' + n + '"]');
    return el ? { n, char: el.innerText.trim(), label: el.getAttribute('aria-label') } : null;
  }).filter(Boolean)`);
  const bad = symbols.filter((s) => !['◆', '◇'].includes(s.char) || !s.label);
  if (bad.length) throw new Error(`符号或读屏名不对：${JSON.stringify(bad)}`);
  // 「已校对」只出现一次
  const bodyText = await body();
  const count = (bodyText.match(/已校对/g) || []).length;
  if (count > 1) throw new Error(`页面上「已校对」出现了 ${count} 次`);
  return { legendPos, symbols: symbols.length, verifiedWordCount: count };
});

await step('上传页：副标题与零付费说明已移除', async () => {
  await goto('#/review/upload');
  await waitFor(has('take-photo'), '上传页');
  const bodyText = await body();
  const removed = ['识别在这台设备上完成', '零付费方案', '照片不会离开这台设备'];
  const left = removed.filter((s) => bodyText.includes(s));
  if (left.length) throw new Error(`仍存在旧文案：${left.join('、')}`);
  if (!bodyText.includes('先把题目拍下来')) throw new Error('标题丢失');
  return { removed: removed.length };
});

await step('首页：新的一句在，旧的一句不在', async () => {
  await goto('#/');
  await waitFor(has('home-review-photo'), '首页');
  const bodyText = await body();
  if (!bodyText.includes('从你记得的一步说起，我们一起理清这道题。')) throw new Error('新文案缺失');
  if (bodyText.includes('AI 只提问、不给答案')) throw new Error('旧文案仍在');
  return true;
});

await step('教师页：无副标题、短标签、口径可折叠', async () => {
  await goto('#/review/teacher');
  await waitFor(has('stats-chip'), '统计短标签');
  const bodyText = await body();
  if (bodyText.includes('按题号看：多少人参与')) throw new Error('副标题仍在');
  const chip = (await ev(text('stats-chip'))).trim();
  if (!/^模拟班级 ·\s*\d+\s*人参与$/.test(chip) && !/模拟班级 · 第 \d+ 题 · \d+ 人参与/.test(chip)) {
    throw new Error(`短标签不对：${chip}`);
  }
  const beforeOpen = await ev(`!!document.querySelector('[data-role="method-panel"]')`);
  if (beforeOpen) throw new Error('口径默认展开，应收起');
  await click('toggle-method');
  await sleep(250);
  const opened = await body();
  if (!opened.includes('分母＝参与人数')) throw new Error('展开后没有口径说明');
  await shot('teacher-method');
  return { chip };
});

/* ---------- 盐酸稀释题全流程 ---------- */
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

let flow = null;
await step('培养皿：导入稀释题并填写答案与原话', async () => {
  await goto('#/review/paper');
  await waitFor(has('paper-file-input'), '导入框');
  const b64 = fs.readFileSync(paperPath).toString('base64');
  await ev(`(() => {
    const b64=${JSON.stringify(b64)}; const bin=atob(b64); const arr=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);
    const dt=new DataTransfer(); dt.items.add(new File([arr],'d.chempaper.json',{type:'application/json'}));
    const inp=document.querySelector('[data-role="paper-file-input"]'); inp.files=dt.files;
    inp.dispatchEvent(new Event('change',{bubbles:true})); return true;
  })()`);
  await waitFor(has('imported-pick-12'), '第 12 题');
  await click('imported-pick-12');
  await waitFor(has('recall-answer'), '原答案输入');
  await setValue('recall-answer', '0.1 mol/L');
  await setValue('recall-basis', '稀释前后溶质的物质的量不变');
  const stepIds = await ev(
    `[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.value).filter(v=>v&&v!=='custom'&&v!=='unknown')`,
  );
  await setValue('recall-hardest', stepIds[0]);
  await click('recall-next');
  await waitFor(has('recap-next'), '核对页');
  return { stepIds };
});

await step('核对页：知识点是稀释相关，不含平衡常数/勒夏特列', async () => {
  const bodyText = await body();
  const bad = ['平衡常数', '勒夏特列', '化学平衡'].filter((s) => bodyText.includes(s));
  if (bad.length) throw new Error(`出现了不相关知识点：${bad.join('、')}`);
  if (!bodyText.includes('物质的量浓度')) throw new Error('缺少「物质的量浓度」');
  if (!bodyText.includes('稀释前后溶质的物质的量不变')) throw new Error('缺少稀释规律知识点');
  await shot('recap-dilution');
  const kcIds = await ev(`[...document.querySelectorAll('[data-role^="kc-"]')].map(e=>e.getAttribute('data-role'))`);
  return { kcIds };
});

await step('追问：承接原话而不是「记不清」', async () => {
  await click('recap-next');
  await waitFor(has('branch-label'), '追问开始');
  const label = await ev(text('branch-label'));
  const first = await ev(`(document.querySelectorAll('[data-role="ai-turn"]')[0]||{}).innerText||''`);
  if (label.includes('记不清')) throw new Error(`系统分不出类却显示记不清：${label}`);
  if (!first.includes('稀释前后溶质的物质的量不变')) throw new Error(`追问没有承接原话：${first}`);
  await shot('dialogue-dilution');
  return { label, first };
});

await step('走到小结：原话与答案保留', async () => {
  for (let i = 0; i < 4; i += 1) {
    const open = await ev(has('dialogue-input'));
    if (!open) break;
    await setValue('dialogue-input', i === 0 ? '用的 c1V1 = c2V2' : '应该是稀释后');
    await click('dialogue-send');
    await sleep(250);
  }
  await waitFor(has('diag-concept'), '错因');
  await click('diag-concept');
  await waitFor(has('summary-next'), '小结');
  const out = {
    answer: await ev(text('summary-answer')),
    basis: await ev(text('summary-basis')),
    stuck: await ev(text('summary-stuck')),
  };
  const bodyText = await body();
  if (!out.answer.includes('0.1 mol/L')) throw new Error(`答案丢失：${out.answer}`);
  if (!out.basis.includes('稀释前后溶质的物质的量不变')) throw new Error(`原话丢失：${out.basis}`);
  if (bodyText.includes('氮气') || bodyText.includes('氩气')) throw new Error('出现氮气/氩气');
  await shot('summary-dilution');
  flow = out;
  return out;
});

fs.writeFileSync(path.join(SHOT, 'report.json'), JSON.stringify({ flow, results }, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
ws.close();
process.exit(failed.length ? 1 : 0);