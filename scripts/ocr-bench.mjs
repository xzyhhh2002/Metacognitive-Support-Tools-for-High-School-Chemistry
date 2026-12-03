/**
 * 只跑 OCR 质量测量：上传若干测试图，输出识别文本 / 置信度 / 提示项。
 * 用法：node scripts/ocr-bench.mjs <CDP ws> <img1> [img2] ...
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const images = process.argv.slice(3);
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
const ev = async (e) => {
  const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300));
  return r.result?.result?.value;
};
const has = (role) => `!!document.querySelector('[data-role="${role}"]')`;
async function waitFor(expr, label, timeout = 180000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (await ev(expr)) return true;
    await sleep(200);
  }
  throw new Error(`等待超时：${label}`);
}

await send('Page.enable');
await send('Runtime.enable');

const out = [];
for (const img of images) {
  const b64 = fs.readFileSync(img).toString('base64');
  const name = path.basename(img);
  // 先回首页再进上传页，否则同 hash 导航不会重新挂载组件
  await send('Page.navigate', { url: BASE });
  await sleep(700);
  await send('Page.navigate', { url: `${BASE}#/review/upload` });
  await sleep(1200);
  await waitFor(has('file-input'), '上传框');
  await ev(`(() => {
    const b64 = ${JSON.stringify(b64)};
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([arr], ${JSON.stringify(name)}, { type: 'image/png' }));
    const input = document.querySelector('[data-role="file-input"]');
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await waitFor(has('ocr-stem'), `${name} 识别完成`);
  const data = await ev(`(() => {
    const stem = document.querySelector('[data-role="ocr-stem"]').value;
    const badge = [...document.querySelectorAll('span')].map((s) => s.innerText).find((t) => t.includes('置信度')) || '';
    const flags = [...document.querySelectorAll('li')].map((l) => l.innerText.trim()).filter((t) => t && t.length < 90);
    const options = [...document.querySelectorAll('[data-role^="ocr-option-text-"]')].map((i) => i.value);
    const conds = [...document.querySelectorAll('span')].map((s) => s.innerText.replace('×','').trim()).filter((t) => /^(恒温|恒容|恒压|充入|达到平衡|已达平衡|催化剂|体积不变)$/.test(t));
    return { stem, badge, flags, options, conds };
  })()`);
  out.push({ name, ...data });
  console.log(`\n=== ${name} ===`);
  console.log(`置信度：${data.badge.replace('识别置信度', '')}`);
  console.log(`条件：${data.conds.join(' / ') || '（无）'}`);
  console.log(`选项（${data.options.length}）：`);
  data.options.forEach((o, i) => console.log(`  ${'ABCD'[i]}. ${o}`));
  console.log('提示：');
  data.flags.forEach((f) => console.log(`  - ${f}`));
  console.log('题干：');
  console.log(data.stem.split('\n').map((l) => '  ' + l).join('\n'));
}

fs.mkdirSync('.tmp/ocr-bench', { recursive: true });
fs.writeFileSync('.tmp/ocr-bench/result.json', JSON.stringify(out, null, 2));
console.log('\n结果已写入 .tmp/ocr-bench/result.json');
ws.close();
process.exit(0);