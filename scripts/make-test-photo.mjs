/**
 * 生成“类拍照”化学题测试图，用于实测浏览器本地 OCR。
 *
 * 说明：这不是相机实拍，而是用浏览器渲染的印刷体再叠加轻微旋转/模糊/色偏，
 * 用来模拟手机翻拍的退化。真实照片通常更差。
 *
 * 用法：
 *   node scripts/make-test-photo.mjs <CDP ws> <输出路径> [clear|poor] [equilibrium|dilution]
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const outRel = process.argv[3] || '.tmp/test-photo/question-a.png';
const variant = process.argv[4] || 'clear';
const kind = process.argv[5] || 'equilibrium';

if (!wsUrl) {
  console.error('缺少 CDP WebSocket 地址');
  process.exit(2);
}

const EQUILIBRIUM = `
  <div class="q">
    <b>9.</b> 一定温度下，在恒容密闭容器中进行反应
    N<sub>2</sub>(g) + 3H<sub>2</sub>(g) &#8652; 2NH<sub>3</sub>(g)，
    达到平衡后，向容器中充入少量氩气（Ar，不参与反应）。下列说法正确的是
  </div>
  <div class="opt">A. 平衡向正反应方向移动</div>
  <div class="opt">B. 平衡向逆反应方向移动</div>
  <div class="opt">C. 平衡不移动，各组分浓度均不变</div>
  <div class="opt">D. 平衡不移动，但 N<sub>2</sub> 的浓度增大</div>
  <div class="fig">
    <svg width="300" height="120" viewBox="0 0 300 120">
      <line x1="34" y1="98" x2="286" y2="98" stroke="#444" stroke-width="1.4"/>
      <line x1="34" y1="98" x2="34" y2="12" stroke="#444" stroke-width="1.4"/>
      <polyline points="34,90 90,60 150,40 210,30 280,26" fill="none" stroke="#2b6cb0" stroke-width="2"/>
      <text x="150" y="115" font-size="11" fill="#444" text-anchor="middle">时间 t / s</text>
      <text x="6" y="60" font-size="11" fill="#444" transform="rotate(-90 6,60)">c / mol·L</text>
    </svg>
    <div class="cap">图 3　反应过程中 c(NH<sub>3</sub>) 随时间的变化</div>
  </div>
  <div class="q" style="margin-top:14px">
    <b>10.</b> 同温下，将该容器体积压缩为原来的一半，其他条件不变，平衡将如何移动？请说明依据。
  </div>`;

const DILUTION = `
  <div class="q">
    <b>12.</b> 取 10 mL 2.0 mol·L<sup>-1</sup> 的盐酸，加水稀释至 250 mL。
    稀释后盐酸的物质的量浓度是多少？请写出计算过程。
  </div>
  <div class="q" style="margin-top:14px">
    <b>13.</b> 上述稀释过程中，盐酸的物质的量是否发生变化？为什么？
  </div>`;

const HTML = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<style>
  @page { margin: 0 }
  body { margin:0; background:#e8e5df; font-family: "SimSun","Songti SC",serif; }
  .paper {
    width: 720px; padding: 56px 48px 64px; background:#fdfcf8; color:#1a1a1a;
    box-shadow: 0 8px 24px rgba(0,0,0,.12);
    font-size:17px; line-height:1.95;
    ${variant === 'poor' ? 'filter: blur(0.9px) contrast(0.82) sepia(0.14);' : 'filter: blur(0.35px) contrast(0.94) sepia(0.06);'}
    transform: ${variant === 'poor' ? 'rotate(1.6deg) scale(0.985)' : 'rotate(0.8deg) scale(1)'};
  }
  .head { text-align:center; font-size:15px; color:#555; border-bottom:1px solid #ccc; padding-bottom:10px; margin-bottom:18px; }
  .q { text-indent: 0; }
  .opt { margin-left: 1.6em; }
  sub { font-size: 11px; vertical-align: sub; }
  sup { font-size: 11px; vertical-align: super; }
  .fig { margin: 14px 0 10px 1.6em; }
  .fig svg { display:block; }
  .cap { font-size: 12px; color:#666; margin-left:1.6em; }
</style></head><body>
<div class="paper">
  <div class="head">高二化学 · ${kind === 'dilution' ? '溶液浓度计算' : '化学平衡单元测验'}（第 3 页）</div>
  ${kind === 'dilution' ? DILUTION : EQUILIBRIUM}
</div>
</body></html>`;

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

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: 900,
  height: 1100,
  deviceScaleFactor: 2,
  mobile: false,
});
await send('Page.navigate', { url: `data:text/html;charset=utf-8,${encodeURIComponent(HTML)}` });
await new Promise((r) => setTimeout(r, 1200));

const shot = await send('Page.captureScreenshot', { format: 'png' });
if (!shot.result?.data) {
  console.error('截图失败');
  process.exit(1);
}
fs.mkdirSync(path.dirname(outRel), { recursive: true });
fs.writeFileSync(outRel, Buffer.from(shot.result.data, 'base64'));
console.log(`已生成：${outRel}（${(fs.statSync(outRel).size / 1024).toFixed(0)} KB，样式=${variant}，题型=${kind}）`);
ws.close();
process.exit(0);