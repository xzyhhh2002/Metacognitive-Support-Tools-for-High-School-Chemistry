/**
 * 截图巡检：桌面 1280 + 手机 390，四页 + 长题干/多行原话专项。
 * 用法：node scripts/shots.mjs <CDP ws> [输出目录]
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const OUT = process.argv[3] || '.tmp/shots';
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:8787/';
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
async function waitFor(expr, label, timeout = 25000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await ev(expr)) return true;
    await sleep(140);
  }
  throw new Error(`等待超时：${label}`);
}
async function click(role) {
  const ok = await ev(`(() => { const el=document.querySelector('[data-role="${role}"]'); if(!el) return false; el.click(); return true; })()`);
  if (!ok) throw new Error(`找不到：${role}`);
  await sleep(160);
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
  await sleep(120);
}
async function goto(hash) {
  await send('Page.navigate', { url: `${BASE}${hash}` });
  await sleep(950);
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  if (r.result?.data) fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(r.result.data, 'base64'));
}
async function vp(w, h) {
  await send('Emulation.setDeviceMetricsOverride', {
    width: w,
    height: h,
    deviceScaleFactor: w < 500 ? 2 : 1,
    mobile: w < 500,
  });
  await sleep(350);
}

await send('Page.enable');
await send('Runtime.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.navigate', { url: BASE });
await sleep(900);
await ev(`(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).forEach(k=>localStorage.removeItem(k)); return true })()`);

const pages = [
  ['1-home', '#/', 'home-review-photo'],
  ['2-upload', '#/review/upload', 'take-photo'],
  ['3-paper', '#/review/paper', 'paper-pick-3'],
  ['4-teacher', '#/review/teacher', 'participants-value'],
];

for (const [name, hash, role] of pages) {
  for (const [w, h, tag] of [[1280, 900, 'desktop'], [390, 844, 'mobile']]) {
    await vp(w, h);
    await goto(hash);
    await waitFor(has(role), `${name} ${tag}`);
    const overflow = await ev('document.documentElement.scrollWidth > innerWidth + 1');
    await shot(`${name}-${tag}`);
    console.log(`${name}-${tag}: 横向溢出=${overflow}`);
  }
}

/* 长题干 + 多行原话：用第 4 题（含方程式）+ 多行理由 */
await vp(1280, 1000);
await goto('#/review/paper');
await waitFor(has('paper-pick-4'), '试卷列表');
await click('paper-pick-4');
await waitFor(has('recall-choice-C'), '复盘页');
await click('recall-choice-C');
const longBasis =
  '我当时看到“恒压”两个字，想到的是充入氩气以后总压强会变大，\n' +
  '所以就直接按“压强增大、平衡向气体分子数少的方向移动”去判断了。\n' +
  '后来才意识到恒压下体积其实会变大，各组分浓度反而是变小的。';
await setValue('recall-basis', longBasis);
const ids = await ev(
  `[...document.querySelectorAll('[data-role="recall-hardest"] option')].map(o=>o.value).filter(v=>v&&v!=='custom'&&v!=='unknown')`,
);
await setValue('recall-hardest', ids[0]);
await shot('5-long-stem-desktop');
await vp(390, 844);
await shot('5-long-stem-mobile');

/* 键盘焦点检查：用真实 Tab 键进入焦点，才会触发 :focus-visible */
await ev(`(() => { document.body.focus(); return true })()`);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
await sleep(250);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
await sleep(250);
const focus = await ev(`(() => {
  const el = document.activeElement;
  const s = getComputedStyle(el);
  return { tag: el.tagName, text: el.innerText.trim().slice(0, 16), outline: s.outlineWidth + ' ' + s.outlineColor, offset: s.outlineOffset };
})()`);
console.log('focus:', JSON.stringify(focus));
await shot('6-focus-desktop');

ws.close();
process.exit(0);