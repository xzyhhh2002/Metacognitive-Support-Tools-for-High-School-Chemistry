/**
 * 生成一份带文字层的化学试卷 PDF（用于师生交接验收，非预置试卷）。
 * 用 Chrome 的 printToPDF，得到的是真实文字层，不是扫描图。
 *
 * 用法：node scripts/make-test-pdf.mjs <CDP ws> <输出路径>
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
const outRel = process.argv[3] || '.tmp/test-paper/new-paper.pdf';
if (!wsUrl) {
  console.error('缺少 CDP WebSocket 地址');
  process.exit(2);
}

const HTML = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<style>
  @page { size: A4; margin: 18mm 16mm; }
  body { font-family: "SimSun","Songti SC",serif; font-size: 11.5pt; line-height: 1.9; color:#111; }
  h1 { font-size: 15pt; text-align:center; margin: 0 0 4mm; font-weight: 600; }
  .sub { text-align:center; font-size: 9.5pt; color:#555; margin-bottom: 7mm; }
  .q { margin: 0 0 3.5mm; }
  .opt { margin-left: 6mm; }
  sub { font-size: 8pt; vertical-align: sub; }
  sup { font-size: 8pt; vertical-align: super; }
  .hint { color:#666; font-size: 9pt; }
</style></head><body>
<h1>高二化学 · 化学反应速率与化学平衡 单元检测</h1>
<div class="sub">班级________ 姓名________ 学号________ 2026 年 12 月</div>

<div class="q"><b>1.</b> 下列关于化学反应速率的说法中，正确的是</div>
<div class="opt">A. 反应速率越大，反应物的转化率一定越高</div>
<div class="opt">B. 用不同物质表示同一反应的速率时，数值一定相同</div>
<div class="opt">C. 升高温度可以增大活化分子百分数，从而加快反应速率</div>
<div class="opt">D. 加入催化剂可以改变反应的焓变</div>

<div class="q"><b>2.</b> 一定温度下，在恒容密闭容器中进行反应 2NO<sub>2</sub>(g) &#8652; N<sub>2</sub>O<sub>4</sub>(g) ΔH &lt; 0。达到平衡后，下列操作能使混合气体颜色变深的是</div>
<div class="opt">A. 压缩容器体积　B. 升高温度　C. 充入少量 N<sub>2</sub>O<sub>4</sub>　D. 加入催化剂</div>

<div class="q"><b>3.</b> 一定温度下，在恒容密闭容器中，反应 N<sub>2</sub>(g) + 3H<sub>2</sub>(g) &#8652; 2NH<sub>3</sub>(g) 已达平衡。现向容器中充入少量氩气（Ar，不参与反应），平衡将</div>
<div class="opt">A. 向正反应方向移动　B. 向逆反应方向移动　C. 不移动　D. 先正向后逆向移动</div>

<div class="q"><b>4.</b> 对于反应 Fe(s) + 4H<sub>2</sub>O(g) &#8652; Fe<sub>3</sub>O<sub>4</sub>(s) + 4H<sub>2</sub>(g)，其平衡常数表达式为</div>
<div class="opt">A. K = c(H<sub>2</sub>)<sup>4</sup> / c(H<sub>2</sub>O)<sup>4</sup>　B. K = c(Fe<sub>3</sub>O<sub>4</sub>)·c(H<sub>2</sub>)<sup>4</sup> / [c(Fe)·c(H<sub>2</sub>O)<sup>4</sup>]</div>
<div class="opt">C. K = c(H<sub>2</sub>) / c(H<sub>2</sub>O)　D. K = c(H<sub>2</sub>O)<sup>4</sup> / c(H<sub>2</sub>)<sup>4</sup></div>

<div class="q"><b>5.</b> 一定温度下，在 2 L 密闭容器中充入 4 mol SO<sub>2</sub> 和 2 mol O<sub>2</sub>，发生反应 2SO<sub>2</sub>(g) + O<sub>2</sub>(g) &#8652; 2SO<sub>3</sub>(g)。达到平衡时测得 SO<sub>3</sub> 为 2.4 mol，则 SO<sub>2</sub> 的转化率为</div>
<div class="opt">A. 30%　B. 40%　C. 60%　D. 80%</div>

<div class="q"><b>6.</b> 工业合成氨 N<sub>2</sub>(g) + 3H<sub>2</sub>(g) &#8652; 2NH<sub>3</sub>(g) ΔH &lt; 0。从平衡移动的角度说明：为什么工业上采用较高压强、而不是尽可能高的温度？<span class="hint">（简答）</span></div>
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
await send('Page.navigate', { url: `data:text/html;charset=utf-8,${encodeURIComponent(HTML)}` });
await new Promise((r) => setTimeout(r, 1200));
const pdf = await send('Page.printToPDF', {
  printBackground: true,
  paperWidth: 8.27,
  paperHeight: 11.69,
  marginTop: 0,
  marginBottom: 0,
  marginLeft: 0,
  marginRight: 0,
});
if (!pdf.result?.data) {
  console.error('生成 PDF 失败');
  process.exit(1);
}
fs.mkdirSync(path.dirname(outRel), { recursive: true });
fs.writeFileSync(outRel, Buffer.from(pdf.result.data, 'base64'));
console.log(`已生成：${outRel}（${(fs.statSync(outRel).size / 1024).toFixed(0)} KB）`);
ws.close();
process.exit(0);