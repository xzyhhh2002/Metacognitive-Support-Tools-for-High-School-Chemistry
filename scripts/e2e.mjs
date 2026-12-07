/**
 * 端到端冒烟测试：用 Chrome DevTools Protocol 驱动真实浏览器，完整走一遍学习流程。
 *
 * 用法：
 *   1) 启动应用：npm run dev   （或 npm run build && npm start）
 *   2) 启动无头 Chrome：chrome --headless=new --remote-debugging-port=9222 --user-data-dir=<dir> about:blank
 *   3) node scripts/e2e.mjs http://127.0.0.1:5173/devtools/page/<id>
 *
 * 这个脚本只在开发时使用，不参与生产构建。
 */
import fs from 'node:fs';
import path from 'node:path';

const wsUrl = process.argv[2];
if (!wsUrl) {
  console.error('缺少 CDP WebSocket 地址');
  process.exit(2);
}
const BASE = process.env.E2E_BASE || 'http://127.0.0.1:5173/';
const OUT_DIR = process.env.E2E_OUT || path.resolve('.tmp/e2e');
const DOWNLOAD_DIR = path.resolve('.tmp/downloads');

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });

/* ------------------------------------------------------------------ */
/* CDP 客户端                                                          */
/* ------------------------------------------------------------------ */

const ws = new WebSocket(wsUrl);
const pending = new Map();
let nextId = 1;
const consoleErrors = [];
let pass = 0;
let fail = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});

ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(`${msg.error.message} (${JSON.stringify(msg.error.data ?? '')})`));
    else resolve(msg.result);
    return;
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    consoleErrors.push(`exception: ${d.exception?.description || d.text}`);
  }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(`console.error: ${msg.params.args.map((a) => a.value ?? a.description).join(' ')}`);
  }
});

function send(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        reject(new Error(`CDP 超时：${method}`));
      }
    }, 30000);
  });
}

async function evaluate(expression) {
  const res = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (res.exceptionDetails) {
    throw new Error(`页面脚本异常：${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`);
  }
  return res.result?.value;
}

async function waitFor(expr, label, timeout = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      if (await evaluate(expr)) return true;
    } catch {
      /* 页面切换期间上下文可能短暂失效 */
    }
    await sleep(120);
  }
  throw new Error(`等待超时：${label}`);
}

const bodyText = () => evaluate('document.body.innerText');
const waitText = (text, timeout = 12000) =>
  waitFor(
    `document.body.innerText.includes(${JSON.stringify(text)})`,
    `页面出现「${text}」`,
    timeout,
  );

async function step(name, fn) {
  process.stdout.write(`  · ${name} ... `);
  try {
    await fn();
    pass += 1;
    console.log('OK');
  } catch (err) {
    fail += 1;
    console.log('FAIL');
    console.error(`    ${err.message}`);
    try {
      const t = await bodyText();
      console.error(`    页面片段：${t.replace(/\s+/g, ' ').slice(0, 400)}`);
    } catch {
      /* ignore */
    }
    throw err;
  }
}

async function clickText(text, { exact = false, index = 0 } = {}) {
  const ok = await evaluate(`(() => {
    const t = ${JSON.stringify(text.replace(/\s+/g, ''))};
    const norm = (s) => (s || '').replace(/\\s+/g, '');
    const els = [...document.querySelectorAll('button, a, summary')].filter((e) => e.getClientRects().length > 0);
    const matches = els.filter((e) => ${exact ? 'norm(e.innerText) === t' : 'norm(e.innerText).includes(t)'});
    const el = matches[${index < 0 ? `matches.length ${index}` : index}];
    if (!el) return false;
    el.click();
    return true;
  })()`);
  if (!ok) throw new Error(`找不到可点击元素：「${text}」`);
  await sleep(90);
}

async function clickSelector(selector) {
  const ok = await evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.click();
    return true;
  })()`);
  if (!ok) throw new Error(`找不到元素：${selector}`);
  await sleep(80);
}

async function setValue(selector, value) {
  const ok = await evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  if (!ok) throw new Error(`无法写入：${selector}`);
  await sleep(60);
}

/* ------------------------------------------------------------------ */
/* 布局审计                                                            */
/* ------------------------------------------------------------------ */

async function auditLayout(label) {
  const res = await evaluate(`(() => {
    const vw = window.innerWidth;
    const issues = [];
    document.querySelectorAll('main *').forEach((el) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') return;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      if (r.right > vw + 1.5) {
        let p = el.parentElement;
        let allowed = false;
        while (p) {
          const ps = getComputedStyle(p);
          if (ps.overflowX === 'auto' || ps.overflowX === 'scroll' || ps.overflowX === 'hidden') {
            allowed = true;
            break;
          }
          p = p.parentElement;
        }
        if (!allowed) {
          const cls = typeof el.className === 'string' ? el.className.slice(0, 40) : '';
          issues.push(el.tagName.toLowerCase() + '.' + cls.replace(/\\s+/g, '.') + ' right=' + Math.round(r.right));
        }
      }
    });
    const header = document.querySelector('header');
    const heading = document.querySelector('main h1, main h2');
    if (header && heading && window.scrollY < 4) {
      const hb = header.getBoundingClientRect().bottom;
      const ht = heading.getBoundingClientRect().top;
      if (ht < hb - 4) issues.push('标题被吸顶栏遮挡 top=' + Math.round(ht) + ' headerBottom=' + Math.round(hb));
    }
    const canvases = [...document.querySelectorAll('canvas')].map((c) => {
      let colored = -1;
      try {
        const d = c.getContext('2d').getImageData(0, 0, Math.min(c.width, 700), Math.min(c.height, 500)).data;
        colored = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] > 10 && !(d[i] > 244 && d[i + 1] > 244 && d[i + 2] > 244)) colored += 1;
        }
      } catch (e) {
        colored = -1;
      }
      return { w: c.width, h: c.height, colored };
    });
    return { issues: issues.slice(0, 6), canvases, docW: document.documentElement.scrollWidth, vw };
  })()`);

  const problems = [...res.issues];
  if (res.docW > res.vw + 1) problems.push(`文档宽度 ${res.docW} 超出视口 ${res.vw}`);
  for (const c of res.canvases) {
    if (c.w < 40 || c.h < 20) problems.push(`图表尺寸异常 ${c.w}x${c.h}`);
    if (c.colored <= 0) problems.push('图表没有绘制出内容（画布为空）');
  }
  if (problems.length) throw new Error(`[${label}] ${problems.join(' | ')}`);
  return res.canvases.length;
}

async function screenshot(name, { fullPage = false } = {}) {
  let params = { format: 'png' };
  if (fullPage) {
    const metrics = await send('Page.getLayoutMetrics');
    const { width, height } = metrics.cssContentSize;
    params = {
      format: 'png',
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width, height: Math.min(height, 6000), scale: 1 },
    };
  }
  const res = await send('Page.captureScreenshot', params);
  fs.writeFileSync(path.join(OUT_DIR, `${name}.png`), Buffer.from(res.data, 'base64'));
}

/* ------------------------------------------------------------------ */
/* 题库答案表（与 src/data/equilibrium.ts 对应，用于自动作答）            */
/* ------------------------------------------------------------------ */

const VERIFICATION_STEPS = [
  { keyword: '正反应和逆反应都仍在进行', keys: ['T'], conf: 4 },
  { keyword: '气体的总压强不再变化', keys: ['A'], conf: 4 }, // 故意漏选 C → 错
  { keyword: '关于化学平衡常数 K', keys: ['B'], conf: 5 },
  { keyword: 'Fe(s) + 4H₂O(g)', keys: ['A'], conf: 4 },
  { keyword: 'K = 0.15', keys: ['B'], conf: 5 }, // 故意选错 → 高信心错误
  { keyword: '使用催化剂能提高正反应速率', keys: ['F'], conf: 4 },
  { keyword: '充入少量氩气', keys: ['A'], conf: 3 }, // 故意选错
  { keyword: '对于已达平衡的放热反应', keys: ['A'], conf: 3 },
  {
    keyword: '并判断：在其他条件不变时',
    kind: 'short',
    text: 'K = c(CO)·c(H₂)/c(H₂O)，固体 C 不写入表达式。只增大 c(H₂O) 时 K 不变，因为 K 只与温度有关。',
    conf: 4,
  },
  { keyword: '充入 4 mol SO₂', keys: ['C'], conf: 4 },
  { keyword: 'H₂(g) + I₂(g) ⇌ 2HI(g)', keys: ['B'], conf: 4 }, // 故意选错 → 高信心错误
  { keyword: '工业合成氨', keys: ['B'], conf: 2 },
  {
    keyword: '平衡常数 K 很大',
    kind: 'short',
    text: '不正确。K 只表示反应进行的限度，反应快慢由速率决定，两者没有必然联系，K 大的反应也可能很慢。',
    conf: 3,
  },
];

const CHAT_REPLIES = [
  '那道题我选了 A 就没再往下看，觉得压强不变就够了。',
  '我可能是把压强和浓度分开想了，觉得压强变了平衡就会动。',
  '我原来记的是“条件一变平衡就动”，没去想这个条件到底有没有改变浓度。',
  '以前做这类题也错过，老师讲完我就过去了，没有回头想自己当时为什么那么选。',
  '下次我先列出各物质的浓度有没有变，再判断平衡动不动，然后用新题检验。',
  '我还想知道，K 和速率到底应该怎么区分。',
];

/* ------------------------------------------------------------------ */
/* 流程                                                                */
/* ------------------------------------------------------------------ */

async function runSelfAssessment({ selfScore = 82 } = {}) {
  await waitText('先别问任何人');
  await setValue('[data-role="self-mastered"]', '平衡常数 K 只跟温度有关，勒夏特列原理我会用，三段式也会列。');
  await setValue('[data-role="self-unfamiliar"]', '恒容充惰性气体那类题总是判断错，平衡常数计算有时忘记用平衡浓度。');
  await setValue('[data-role="self-uncertain"]', '我不太确定 K 和反应速率之间到底有没有关系。');
  await clickText('平衡状态的建立与标志', { index: 0 });
  await clickText('平衡常数的含义与表达式', { index: 0 });
  await clickText('速率变化与平衡移动的区分', { index: -1 });
  await setValue('input[type="range"]', String(selfScore));
  await clickSelector('[aria-label^="信心 4 分"]');
  await clickText('提交并锁定这份判断');
}

async function runVerification() {
  await waitText('先给出你的答案和信心');
  for (let i = 0; i < VERIFICATION_STEPS.length; i += 1) {
    const s = VERIFICATION_STEPS[i];
    await waitText(s.keyword);
    await clickSelector(`[aria-label^="信心 ${s.conf} 分"]`);
    if (s.kind === 'short') {
      await setValue('[data-role="short-answer"]', s.text);
    } else {
      for (const key of s.keys) await clickSelector(`[data-option="${key}"]`);
    }
    await clickText('记录并继续');
    await sleep(150);
  }
  await waitText('实际表现与你的自评，放在一起看');
}

async function runChat({ expectFallback = false } = {}) {
  await waitText('它不会给你答案，只会问你问题', 15000);

  if (expectFallback) {
    await waitText('真实模型调用失败', 20000);
    await clickText('切换到演示模式');
    await waitText('你在开始前给自己打的是', 15000);
    return;
  }

  await waitText('你在开始前给自己打的是', 15000);
  for (const reply of CHAT_REPLIES) {
    const finished = await evaluate('document.body.innerText.includes("对话已结束")');
    if (finished) break;
    await setValue('textarea[placeholder*="用自己的话说"]', reply);
    await clickText('发送');
    await waitFor(
      `document.querySelectorAll('.rounded-2xl.rounded-tl-md').length >= 1`,
      'AI 回复出现',
      12000,
    );
    await sleep(900);
  }
  const finished = await evaluate('document.body.innerText.includes("对话已结束")');
  if (!finished) {
    await clickText('结束本轮对话');
    await clickText('结束并去写反思');
  }
  await waitText('对话已结束');
}

async function runReflection() {
  await waitText('现在轮到你自己写');
  await setValue(
    '[data-role="reflection-mastered"]',
    '我现在能自己写出 K 的表达式，也知道了固体不写进表达式；三段式列得更熟了。',
  );
  await setValue(
    '[data-role="reflection-notMastered"]',
    '恒容充惰性气体时平衡不动，这一点我还是会犹豫；平衡常数的计算也容易代错浓度。',
  );
  await setValue(
    '[data-role="reflection-cause"]',
    '我原来把“条件改变”和“平衡移动”当成一回事，没有回到浓度有没有真的改变这一步。',
  );
  await setValue(
    '[data-role="reflection-habitGap"]',
    '平时我做完题只对答案，看懂了就不管了，很少问自己当时为什么那样想。',
  );
  await setValue(
    '[data-role="reflection-nextPlan"]',
    '这周找 3 道恒容充惰性气体的题，每题先写出各物质浓度是否变化，再判断平衡；做完在旁边写一句我为什么犹豫。',
  );
  await clickText('提交我的反思');
  await waitText('反馈：指出位置，不改写原文');
  await clickText('生成我的学习报告');
}

async function runTransfer() {
  await waitText('这一关没有 AI');
  // 第 1 题：故意答错，然后自己写错误归因
  await waitText('2NO₂(g)');
  await clickSelector('[aria-label="对自己这道题掌握程度的判断"]');
  await clickSelector('[data-option="A"]');
  await clickText('提交答案');
  await waitText('这道题答错了');
  await setValue('[data-role="error-analysis"]', '我把平衡浓度直接用了起始浓度，没有先算变化量，所以 K 算错了。');
  await clickText('下一题');

  // 第 2 题：答对
  await waitText('CO(g) + H₂O(g)');
  await clickSelector('[data-option="A"]');
  await clickText('提交答案');
  await waitText('答对了');
  await clickText('下一题');

  // 第 3 题：简答
  await waitText('工业合成氨反应');
  await setValue(
    '[data-role="short-answer"]',
    '降温有利于平衡正向移动、提高产率；但温度太低反应速率慢，催化剂活性也不足，所以要折中。',
  );
  await clickText('提交答案');
  await waitText('答对了');
  await clickText('完成，写改进策略');

  await waitText('你的改进策略');
  await setValue(
    '#next-plan',
    '下周先重做这次错的两道题，做之前把条件逐条写下来，再判断平衡移动方向；每天花十分钟整理错题原因。',
  );
  await clickText('提交并查看结果');
  await waitText('迁移测试完成');
}

/* ------------------------------------------------------------------ */

console.log('\n=== 化学元认知 · 端到端测试 ===\n');

await send('Runtime.enable');
await send('Page.enable');
try {
  await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOAD_DIR });
} catch {
  try {
    await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOAD_DIR });
  } catch {
    console.log('（下载目录未能设置，跳过文件落盘校验）');
  }
}

await step('打开首页并加载应用', async () => {
  await send('Page.navigate', { url: BASE });
  await sleep(500);
  // 每次测试从干净的本地数据开始
  await evaluate('localStorage.clear()');
  fs.rmSync(DOWNLOAD_DIR, { recursive: true, force: true });
  fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
  await send('Page.reload', { ignoreCache: true });
  await waitText('复盘一道错题', 20000);
  await waitText('复盘一道错题');
  await waitText('检查单元掌握情况');
  await auditLayout('首页');
});
await screenshot('01-home');

await step('首页选择单元并开始', async () => {
  await clickText('检查单元掌握情况');
  await waitText('进入单元训练', 10000);
  await clickText('进入单元训练');
  await waitText('先别问任何人');
});

await step('第 1 步：填写自我评价并锁定', async () => {
  await auditLayout('自我评价');
  await runSelfAssessment({ selfScore: 82 });
  await waitText('先给出你的答案和信心');
});
await screenshot('02-self-locked');

await step('自评锁定后只读，不能被改写', async () => {
  await clickText('自我评价');
  await waitText('原始记录已锁定');
  const editable = await evaluate('document.querySelectorAll("[data-role^=\\"self-\\"]").length');
  if (editable > 0) throw new Error('锁定后仍然出现可编辑输入框');
  await clickText('知识验证');
  await waitText('先给出你的答案和信心');
});

await step('第 2 步：完成 13 道题的作答（含简答）', async () => {
  await runVerification();
});

await step('测试结果页：校准与知识点证据', async () => {
  await waitText('校准结果');
  await waitText('各知识点掌握情况');
  await waitText('证据不足');
  await auditLayout('测试结果');
  await screenshot('03-verify-review', { fullPage: true });
  await clickText('带着这些结果，和 AI 谈谈');
});

await step('第 3 步：苏格拉底对话（演示模式）', async () => {
  await runChat();
  await auditLayout('AI 对话');
});

await step('对话内容审计：不泄题、一次只问一个问题、原话不丢', async () => {
  const result = await evaluate(`(() => {
    const sessions = JSON.parse(localStorage.getItem('chem-meta.sessions.v1') || '[]');
    const s = sessions[sessions.length - 1];
    const turns = (s.chat && s.chat.turns) || [];
    const ai = turns.filter((t) => t.role === 'ai');
    const student = turns.filter((t) => t.role === 'student');
    const forbidden = ['正确答案', '答案是', '应该选', '你之所以', '因为你不', '说明你没有', '你没有掌握', '标准答案'];
    const issues = [];
    ai.forEach((t, i) => {
      forbidden.forEach((w) => {
        if (t.text.includes(w)) issues.push('AI 第 ' + (i + 1) + ' 条出现「' + w + '」');
      });
      const q = (t.text.match(/？/g) || []).length;
      if (q > 1) issues.push('AI 第 ' + (i + 1) + ' 条包含 ' + q + ' 个问句');
      if (t.text.length > 420) issues.push('AI 第 ' + (i + 1) + ' 条过长（' + t.text.length + ' 字）');
    });
    const replies = ${JSON.stringify(CHAT_REPLIES)};
    replies.forEach((r) => {
      if (!student.some((t) => t.text === r)) issues.push('学生原话被改动或丢失：' + r.slice(0, 12));
    });
    return { issues, aiCount: ai.length, studentCount: student.length, stage: s.chat && s.chat.currentStage };
  })()`);
  if (result.issues.length) throw new Error(result.issues.join(' | '));
  if (result.aiCount < 4) throw new Error(`AI 发言过少：${result.aiCount}`);
  if (result.studentCount < 4) throw new Error(`学生发言过少：${result.studentCount}`);
  if (result.aiCount < result.studentCount) throw new Error('存在没有被回应的学生发言');
});
await screenshot('04-chat-finished');
await step('对话结束后进入独立反思', async () => {
  await clickText('去写独立反思');
  await waitText('现在轮到你自己写');
});

await step('第 4 步：独立反思与反馈', async () => {
  await runReflection();
  const stored = await evaluate(`(() => {
    const sessions = JSON.parse(localStorage.getItem('chem-meta.sessions.v1') || '[]');
    const s = sessions[sessions.length - 1];
    return {
      nextPlan: s.reflection && s.reflection.nextPlan,
      cause: s.reflection && s.reflection.cause,
      feedback: s.reflection && s.reflection.aiFeedback && s.reflection.aiFeedback.text,
      submitted: !!(s.reflection && s.reflection.submittedAt),
    };
  })()`);
  if (!stored.submitted) throw new Error('反思没有记录提交时间');
  if (!stored.nextPlan?.includes('这周找 3 道恒容充惰性气体的题')) throw new Error('反思原文被改写');
  if (!stored.cause?.includes('没有回到浓度有没有真的改变这一步')) throw new Error('反思原文被改写');
  if (!stored.feedback) throw new Error('缺少反馈文本');
});

await step('第 5 步：学习报告与图表', async () => {
  await waitText('自我判断 vs 实际表现');
  await waitText('AI 对话中的关键反思');
  const canvases = await evaluate('document.querySelectorAll("canvas").length');
  if (canvases < 2) throw new Error(`图表数量不足：${canvases}`);
  await auditLayout('学习报告');
  await screenshot('05-report', { fullPage: true });
});

await step('打印样式（导出 PDF）确实隐藏交互元素', async () => {
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  await sleep(300);
  const info = await evaluate(`(() => {
    const noPrint = [...document.querySelectorAll('.no-print')];
    const header = document.querySelector('.print-only');
    return {
      total: noPrint.length,
      hiddenAll: noPrint.every((el) => getComputedStyle(el).display === 'none'),
      headerShown: header ? getComputedStyle(header).display !== 'none' : false,
      headerText: header ? header.innerText.slice(0, 40) : '',
    };
  })()`);
  await send('Emulation.setEmulatedMedia', { media: '' });
  if (info.total === 0) throw new Error('没有找到需要隐藏的交互元素');
  if (!info.hiddenAll) throw new Error('打印时仍有按钮/导航可见');
  if (!info.headerShown) throw new Error('打印页眉没有显示');
  if (!info.headerText.includes('学习反思报告')) throw new Error('打印页眉内容不正确');
});

await step('导出：JSON 与 CSV 文件真实落盘', async () => {
  const before = new Set(fs.readdirSync(DOWNLOAD_DIR));
  await clickText('导出本次 JSON');
  await sleep(900);
  const afterJson = fs.readdirSync(DOWNLOAD_DIR).filter((f) => f.endsWith('.json') && !before.has(f));
  if (afterJson.length === 0) throw new Error('JSON 文件没有生成');
  const raw = fs.readFileSync(path.join(DOWNLOAD_DIR, afterJson[0]), 'utf8');
  const parsed = JSON.parse(raw);
  if (!parsed.session?.id) throw new Error('导出的 JSON 结构不正确');

  await clickText('导出本次汇总 CSV');
  await sleep(900);
  const csvFiles = fs.readdirSync(DOWNLOAD_DIR).filter((f) => f.endsWith('.csv'));
  if (csvFiles.length === 0) throw new Error('CSV 文件没有生成');
  const csv = fs.readFileSync(path.join(DOWNLOAD_DIR, csvFiles[csvFiles.length - 1]), 'utf8');
  if (!csv.startsWith('\uFEFF')) throw new Error('CSV 缺少 BOM，Excel 打开会乱码');
  if (!csv.includes('会话编号')) throw new Error('CSV 表头不正确');
  if (!csv.includes('AI对话全文')) throw new Error('CSV 缺少对话列');
});

await step('第 6 步：无 AI 迁移测试', async () => {
  await clickText('进入迁移测试');
  await runTransfer();
  await auditLayout('迁移测试');
  await screenshot('06-transfer-result', { fullPage: true });
});

await step('报告页汇总迁移结果', async () => {
  await clickText('回到学习报告');
  await waitText('无 AI 迁移测试');
  await waitText('迁移独立性提示');
  await auditLayout('学习报告（含迁移）');
  await screenshot('07-report-with-transfer', { fullPage: true });
});

await step('数据与设置：会话列表与导出入口', async () => {
  await clickText('数据与设置');
  await waitText('本机数据（1 个会话');
  await waitText('未配置 · 当前使用演示模式');
  await waitText('会话汇总 CSV');
  await auditLayout('数据与设置');
  await screenshot('08-settings', { fullPage: true });
});

await step('刷新后数据仍然存在（localStorage 持久化）', async () => {
  await send('Page.reload', { ignoreCache: false });
  await sleep(600);
  await waitText('本机数据（1 个会话', 15000);
  const locked = await evaluate(`(() => {
    const raw = localStorage.getItem('chem-meta.sessions.v1');
    const list = JSON.parse(raw);
    return list.length >= 1 && list[0].selfAssessment && list[0].selfAssessment.locked === true;
  })()`);
  if (!locked) throw new Error('刷新后自评锁定状态丢失');
  await send('Page.navigate', { url: BASE });
  await waitText('复盘一道错题', 15000);
  // 「继续上次」现在收在单元面板里
  await clickText('检查单元掌握情况');
  await waitText('继续上次：化学平衡', 10000);
});

await step('移动端布局（390×844）无横向溢出', async () => {
  await send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await sleep(500);
  await screenshot('09-mobile-home');
  const overflow = await evaluate(
    'document.documentElement.scrollWidth - window.innerWidth',
  );
  if (overflow > 2) throw new Error(`移动端出现横向溢出：${overflow}px`);
  await send('Emulation.clearDeviceMetricsOverride');
});

await step('真实 AI 未配置时明确报错，并可切回演示模式', async () => {
  await send('Page.navigate', { url: BASE });
  await waitText('复盘一道错题', 15000);
  await clickText('检查单元掌握情况');
  await waitText('真实 AI', 10000);
  await clickText('真实 AI');
  await clickText('进入单元训练');
  await waitText('先别问任何人');
  await runSelfAssessment({ selfScore: 70 });
  await runVerification();
  await clickText('带着这些结果，和 AI 谈谈');
  await runChat({ expectFallback: true });
  await waitText('演示模式');
  const hasOpening = await evaluate('document.body.innerText.includes("你在开始前给自己打的是")');
  if (!hasOpening) throw new Error('切换到演示模式后没有继续对话');
  await screenshot('10-live-fallback');
});

await step('教师可手动切换引导强度（最小干预）', async () => {
  await clickText('最小干预');
  await waitText('切换引导强度？');
  await clickText('确认切换');
  await waitText('只保留两个环节');
  await auditLayout('最小干预');
});

console.log(`\n通过 ${pass} 项，失败 ${fail} 项`);
if (consoleErrors.length) {
  console.log(`\n浏览器控制台错误 ${consoleErrors.length} 条：`);
  consoleErrors.slice(0, 12).forEach((e) => console.log(`  ! ${e}`));
} else {
  console.log('浏览器控制台无 error 级输出。');
}
console.log(`截图目录：${OUT_DIR}`);

ws.close();
process.exit(fail === 0 && consoleErrors.length === 0 ? 0 : 1);