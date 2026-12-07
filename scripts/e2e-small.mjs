/**
 * 小屏验收：360×640 与 390×844
 *  - 首页：点「检查单元掌握情况」后面板标题滚入视野
 *  - 复盘：点选「哪一步最没把握」、输入、收起键盘，确认选择框与保存按钮同时可见且不遮挡，再提交
 *
 * 用法：node scripts/e2e-small.mjs <CDP ws> [BASE]
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const BASE = process.argv[3] || process.env.E2E_BASE || 'http://127.0.0.1:8787/';
const OUT = '.tmp/e2e-small';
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
    await sleep(120);
  }
  throw new Error(`等待超时：${label}`);
}
const click = async (role) => {
  const ok = await ev(`(() => { const el=document.querySelector('[data-role="${role}"]'); if(!el) return false; el.click(); return true; })()`);
  if (!ok) throw new Error(`找不到：${role}`);
  await sleep(200);
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  if (r.result?.data) fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(r.result.data, 'base64'));
};
const vp = async (w, h) => {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
  await sleep(400);
};
const goto = async (hash) => {
  await send('Page.navigate', { url: `${BASE}${hash}` });
  await sleep(1100);
};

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

for (const [w, h] of [
  [360, 640],
  [390, 844],
]) {
  const tag = `${w}x${h}`;

  await step(`${tag} 首页：展开后标题滚入视野`, async () => {
    await vp(w, h);
    await send('Page.navigate', { url: `${BASE}?t=${Date.now()}` });
    await sleep(1400);
    await ev(`(() => { window.scrollTo(0, 0); Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).forEach(k=>localStorage.removeItem(k)); return true })()`);
    await goto('#/');
    await waitFor(has('home-check-unit'), '首页');
    const before = await ev('window.scrollY');
    await click('home-check-unit');
    await waitFor(has('unit-panel'), '单元面板');
    await sleep(700);
    const info = await ev(`(() => {
      const panel = document.querySelector('[data-role="unit-panel"]');
      const title = panel.querySelector('h2');
      const r = title.getBoundingClientRect();
      return {
        scrollY: Math.round(window.scrollY),
        titleTop: Math.round(r.top),
        titleVisible: r.top >= 0 && r.bottom <= innerHeight,
      };
    })()`);
    if (info.scrollY <= before) throw new Error(`展开后没有滚动（${before} → ${info.scrollY}）`);
    if (!info.titleVisible) throw new Error(`面板标题未进入视野：top=${info.titleTop}`);
    await shot(`home-${w}-panel`);
    return info;
  });

  await step(`${tag} 复盘：选择框与保存按钮同时可见，可点选、输入、提交`, async () => {
    await goto('#/review/paper');
    await waitFor(has('paper-pick-3'), '试卷列表');
    await click('paper-pick-3');
    await waitFor(has('recall-choice-C'), '还原想法');
    await click('recall-choice-C');

    // 输入依据（真实键盘事件）
    await ev(`document.querySelector('[data-role="recall-basis"]').focus()`);
    await send('Input.insertText', { text: '压强增大，所以平衡右移' });
    await sleep(200);

    // 点选「哪一步最没把握」：聚焦后按方向键选择，等同真实点选
    await ev(`document.querySelector('[data-role="recall-hardest"]').focus()`);
    await sleep(300);
    for (let i = 0; i < 2; i += 1) {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 });
      await sleep(120);
    }
    const chosen = await ev(`(() => {
      const s = document.querySelector('[data-role="recall-hardest"]');
      return { value: s.value, label: s.options[s.selectedIndex] ? s.options[s.selectedIndex].text : '' };
    })()`);
    if (!chosen.value) throw new Error('方向键没有选中任何一步');

    // 补一句备注，然后收起键盘（blur）
    await ev(`document.querySelector('[data-role="recall-hardest-note"]').focus()`);
    await send('Input.insertText', { text: '这一步当时没想清楚' });
    await ev(`document.activeElement.blur()`);
    await sleep(500);

    // 选择框与保存按钮：都可见、且不重叠
    const geom = await ev(`(() => {
      const sel = document.querySelector('[data-role="recall-hardest"]');
      const btn = document.querySelector('[data-role="recall-next"]');
      const bar = btn.closest('div.sticky') || btn.parentElement;
      const s = sel.getBoundingClientRect();
      const b = btn.getBoundingClientRect();
      const barRect = bar.getBoundingClientRect();
      return {
        select: { top: Math.round(s.top), bottom: Math.round(s.bottom), h: Math.round(s.height) },
        button: { top: Math.round(b.top), bottom: Math.round(b.bottom) },
        bar: { top: Math.round(barRect.top) },
        vh: innerHeight,
        selectVisible: s.top >= 0 && s.bottom <= innerHeight,
        buttonVisible: b.top >= 0 && b.bottom <= innerHeight,
        overlap: s.bottom > b.top && b.bottom > s.top,
        coveredByBar: s.bottom > barRect.top,
        savedValue: sel.value,
      };
    })()`);
    if (!geom.selectVisible) throw new Error(`选择框不可见：${JSON.stringify(geom.select)}`);
    if (!geom.buttonVisible) throw new Error(`保存按钮不可见：${JSON.stringify(geom.button)}`);
    if (geom.overlap || geom.coveredByBar) throw new Error(`按钮遮挡选择框：${JSON.stringify(geom)}`);
    await shot(`recall-${w}-select-and-save`);

    // 提交
    await click('recall-next');
    await waitFor(has('recap-next'), '进入核对页');
    const entered = await ev(`(document.body.innerText.match(/核对：这道题涉及哪些知识点和步骤/)||[''])[0]`);
    if (!entered) throw new Error('提交后没有进入核对页');
    await shot(`recall-${w}-after-save`);
    return { chosen, geom };
  });
}

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`);
ws.close();
process.exit(failed.length ? 1 : 0);