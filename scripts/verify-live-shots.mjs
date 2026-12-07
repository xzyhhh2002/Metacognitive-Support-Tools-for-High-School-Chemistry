/**
 * 线上四页截图 + 对比度/换行/按钮位置检查。
 * 用法：node scripts/verify-live-shots.mjs <CDP ws> [输出目录]
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const OUT = process.argv[3] || '.tmp/live-shots';
const BASE = 'https://xzyhhh2002.github.io/Metacognitive-Support-Tools-for-High-School-Chemistry/';
if (!wsUrl) {
  console.error('缺少 CDP WebSocket 地址');
  process.exit(2);
}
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
async function waitFor(expr, label, timeout = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await ev(expr)) return true;
    await sleep(150);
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
    const p = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(p, 'value').set.call(el, ${JSON.stringify(v)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(140);
};
const goto = async (hash) => {
  await send('Page.navigate', { url: `${BASE}${hash}` });
  await sleep(1400);
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  if (r.result?.data) fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(r.result.data, 'base64'));
};
const vp = async (w, h) => {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: w < 500 ? 2 : 1, mobile: w < 500 });
  await sleep(400);
};

/** WCAG 对比度 */
const contrast = (hex1, hex2) => {
  const lum = (hex) => {
    const n = hex.replace('#', '');
    const c = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
    const f = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
  };
  const [a, b] = [lum(hex1), lum(hex2)].sort((x, y) => y - x);
  return Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.navigate', { url: BASE });
await sleep(1500);
await ev(`(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).forEach(k=>localStorage.removeItem(k)); return true })()`);

const pages = [
  ['1-home', '#/', 'home-review-photo'],
  ['2-upload', '#/review/upload', 'take-photo'],
  ['3-paper', '#/review/paper', 'paper-pick-3'],
  ['4-teacher', '#/review/teacher', 'participants-value'],
];

const report = { pages: {}, contrast: {}, checks: {} };

for (const [name, hash, role] of pages) {
  for (const [w, h, tag] of [[1280, 900, 'desktop'], [390, 844, 'mobile']]) {
    await vp(w, h);
    await goto(hash);
    await waitFor(has(role), `${name}`);
    const overflow = await ev('document.documentElement.scrollWidth > innerWidth + 1');
    const bg = await ev('getComputedStyle(document.body).backgroundColor');
    report.pages[`${name}-${tag}`] = { overflow, bg };
    await shot(`${name}-${tag}`);
    console.log(`${name}-${tag}: overflow=${overflow} bg=${bg}`);
  }
}

/* 对比度：正文/辅助/主按钮 */
report.contrast = {
  '墨黑 on 纸白': contrast('#24251F', '#FAF7F0'),
  '深灰褐 on 纸白': contrast('#625D53', '#FAF7F0'),
  '白字 on 砖红': contrast('#FFFFFF', '#913F2D'),
  '砖红 on 纸白': contrast('#913F2D', '#FAF7F0'),
};
console.log('contrast:', JSON.stringify(report.contrast));

/* 长题干 + 多行原话：第 4 题 */
await vp(1280, 1000);
await goto('#/review/paper');
await waitFor(has('paper-pick-4'), '试卷列表');
await click('paper-pick-4');
await waitFor(has('recall-choice-C'), '复盘');
await click('recall-choice-C');
await setValue(
  'recall-basis',
  '我当时看到“恒压”两个字，想到的是充入氩气以后总压强会变大，\n所以就直接按“压强增大、平衡向气体分子数少的方向移动”去判断了。\n后来才意识到恒压下体积其实会变大，各组分浓度反而是变小的。',
);
const longCheck = await ev(`(() => {
  const stem = document.querySelector('[data-role="review-stem"]');
  const ta = document.querySelector('[data-role="recall-basis"]');
  const btn = document.querySelector('[data-role="recall-next"]');
  const s = getComputedStyle(stem);
  const r = btn.getBoundingClientRect();
  return {
    stemFont: s.fontFamily,
    stemLines: Math.round(stem.getBoundingClientRect().height / parseFloat(s.lineHeight)),
    stemWidth: Math.round(stem.getBoundingClientRect().width),
    containerWidth: Math.round(document.body.clientWidth),
    textareaRows: ta.rows,
    buttonInViewport: r.bottom <= innerHeight && r.top >= 0,
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
  };
})()`);
console.log('long:', JSON.stringify(longCheck));
report.checks.longStem = longCheck;
await shot('5-long-desktop');
await vp(390, 844);
const mobileCheck = await ev(`(() => {
  const stem = document.querySelector('[data-role="review-stem"]');
  const btn = document.querySelector('[data-role="recall-next"]');
  const r = btn.getBoundingClientRect();
  const s = getComputedStyle(stem);
  return {
    stemWidth: Math.round(stem.getBoundingClientRect().width),
    bodyWidth: document.body.clientWidth,
    stepText: (document.querySelector('[data-role="step-indicator"]')||{}).innerText || '',
    buttonInViewport: r.bottom <= innerHeight && r.top >= 0,
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
  };
})()`);
console.log('mobile:', JSON.stringify(mobileCheck));
report.checks.longStemMobile = mobileCheck;
await shot('5-long-mobile');

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
ws.close();
process.exit(0);