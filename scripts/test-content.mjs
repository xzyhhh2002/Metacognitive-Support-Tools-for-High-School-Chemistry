/**
 * 内容与判定自动化测试（在浏览器里跑真实模块）：
 *  - 题库完整性 / 答案选项一致性 / 唯一答案
 *  - 题目级理由判定：正例、反例、否定表达、矛盾表达、无法判断
 *  - 追问随回答变化
 *  - 预置试卷与变式映射
 *
 * 用法：node scripts/test-content.mjs <CDP ws> [BASE]
 */
const wsUrl = process.argv[2];
const BASE = process.argv[3] || 'http://127.0.0.1:8787/';
if (!wsUrl) {
  console.error('缺少 CDP WebSocket 地址');
  process.exit(2);
}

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

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Network.clearBrowserCache');
await send('Page.navigate', { url: `${BASE}?debug=1` });
await sleep(1500);
await ev(`(() => { Object.keys(localStorage).filter(k=>k.startsWith('chem-meta')).forEach(k=>localStorage.removeItem(k)); return true })()`);
await sleep(300);

const result = await ev(`(async () => {
  const q = window.__chemMeta;
  if (!q) return { error: 'no hook' };
  const out = { pass: 0, fail: 0, failures: [], cases: [] };
  const ok = (name, cond, detail) => {
    if (cond) out.pass++;
    else { out.fail++; out.failures.push({ name, detail }); }
  };

  /* 1. 题库完整性 */
  const paper = q.paper.questions;
  ok('预置卷 8 题', paper.length === 8, paper.length);
  for (const item of paper) {
    const keys = item.options.map((o) => o.key);
    ok('第' + item.no + '题有答案并且选项含答案', keys.includes(item.answer), { answer: item.answer, keys });
    ok('第' + item.no + '题选项唯一', new Set(keys).size === keys.length, keys);
    ok('第' + item.no + '题有解析/考点', !!item.focus, item.focus);
    if (item.practices) {
      for (const [cause, pid] of Object.entries(item.practices)) {
        ok('第' + item.no + '题 ' + cause + ' 变式存在', !!q.practiceById(pid), pid);
      }
    }
  }
  const q7 = paper.find((p) => p.no === 7);
  ok('第7题答案为 21.8 (C)', q7.answer === 'C' && q7.options.find((o) => o.key === 'C').text === '21.8', q7);
  const q1 = paper.find((p) => p.no === 1);
  ok('第1题恢复合成氨原题', q1.stem.includes('N₂(g) + 3H₂(g)'), q1.stem);
  const q5 = paper.find((p) => p.no === 5);
  ok('第5题为恒容降温', q5.stem.includes('降低温度') && q5.answer === 'B', q5);
  const q8 = paper.find((p) => p.no === 8);
  ok('第8题为工业数据权衡', /500℃|两组温度/.test(q8.stem) && q8.answer === 'B', q8.stem.slice(0, 30));
  const variant1 = q.practiceById('p-state-judge');
  ok('第1题变式为 H₂/I₂ 且 D 两个都是正反应', variant1.stem.includes('H₂(g) + I₂(g)') && variant1.options.find((o) => o.key === 'D').text.includes('消耗 1 mol H₂') && variant1.options.find((o) => o.key === 'D').text.includes('消耗 1 mol I₂'), variant1.options);

  /* 2. 每道变式的答案都在选项里 */
  for (const p of q.practices) {
    ok('变式 ' + p.id + ' 答案在选项里', p.options.some((o) => o.key === p.answer), p.answer);
    ok('变式 ' + p.id + ' 有判定规则', !!p.judgement, p.id);
  }

  /* 3. 理由判定：表格里的必过用例 */
  const J = (id, text) => q.judgePracticeBasis(q.practiceById(id), text).verdict;
  const cases = [
    ['p-condition-compare', '体积减小，氮气浓度增大', 'opposite'],
    ['p-condition-compare', '体积增大，氮气浓度减小，平衡逆向移动', 'clear'],
    ['p-concept-basics', '反应物浓度不变，平衡不移动', 'clear'],
    ['p-concept-basics', '总压增大，所以平衡正向移动', 'opposite'],
    ['p-concentration-judge', '各反应物浓度并没有增大', 'opposite'],
    ['p-concentration-judge', '体积减小，各反应物浓度增大', 'clear'],
    ['p-concentration-judge', '我只知道总压变大', 'incomplete'],
    ['p-reaction-heat', '升温后 C 的体积分数增大，说明正反应吸热', 'clear'],
    ['p-reaction-heat', '正反应放热', 'opposite'],
    ['p-concentration-judge', '我不确定，可能是这样', 'uncertain'],
    ['p-condition-compare', '体积增大，但浓度减小', 'clear'],
    ['p-condition-compare', '体积增大，浓度增大，平衡正向移动', 'opposite'],
    ['p-temperature-color', '升温向吸热方向移动，NO₂ 增多，颜色变深', 'clear'],
    ['p-temperature-color', '升温平衡正向移动，NO₂ 减少，颜色变浅', 'opposite'],
    ['p-kcalc-legacy', '先算平衡浓度 0.03，再代入 K 得 21.8', 'clear'],
    ['p-kcalc-legacy', 'K = 0.14/0.10 = 1.4', 'opposite'],
    ['p-state-judge', '各组分浓度不变，正逆反应速率都是0。', 'opposite'],
    ['p-state-judge', '正反应速率和逆反应速率均为零，所以达到平衡。', 'opposite'],
    ['p-state-judge', '各组分浓度不再随时间改变。', 'clear'],
    ['p-state-judge', '压强不再改变，说明达到平衡。', 'opposite'],
    ['p-state-judge', '各组分浓度不再变化，所以达到平衡。', 'clear'],
    ['p-kcalc', '各消耗 0.10，平衡浓度 0.10，K = 4.0。', 'clear'],
    ['p-kcalc', 'K=4.0', 'incomplete'],
    ['p-kcalc', 'H₂和I₂平衡浓度均为0.10，所以K=8.0。', 'opposite'],
    ['p-kcalc', '0.25 是倒数，平衡时两者均为0.10，所以 K=4.0。', 'clear'],
    ['p-kcalc', '初始浓度 0.20，直接代入 K = 0.20²/0.20² = 1。', 'opposite'],
    ['p-kcalc', '各消耗 0.10，平衡浓度 0.10，K = 4.0。', 'clear'],
    ['p-industry', '增大压强后平衡向气体分子数增多的方向移动，所以氨的产率提高。', 'opposite'],
    ['p-industry', '增大压强使平衡向气体物质的量更多的一边移动，所以氨的产率提高。', 'opposite'],
    ['p-industry', '加压使平衡向气体分子数减少的方向移动，氨的产率提高。', 'clear'],
    ['p-kexpr', '固体不写入表达式，气态生成物在分子、反应物在分母。', 'clear'],
    ['p-kexpr', '选 A。', 'uncertain'],
  ];
  for (const [id, text, want] of cases) {
    const got = J(id, text);
    ok('判定 ' + id + '「' + text + '」= ' + want, got === want, got);
    out.cases.push({ id, text, want, got });
  }

  /* 4. 追问随回答变化 */
  const profile = q.analyzeSubject({ stem: '恒温恒容，向已达平衡的合成氨体系充入少量氩气。', conditions: ['恒容'] });
  const a1 = q.nextProbe(profile.topic, 'condition-missed', profile, '恒容时氮气的物质的量和体积都不变，所以浓度不变。', 1);
  const b1 = q.nextProbe(profile.topic, 'condition-missed', profile, '加入氩气后，所有气体的浓度都会增大。', 1);
  const c1 = q.nextProbe(profile.topic, 'condition-missed', profile, '我不确定浓度会不会发生变化。', 1);
  ok('同样的自报，正确解释走向验证通过', a1.text !== b1.text && a1.text !== c1.text, [a1.text, b1.text, c1.text]);
  ok('同样的自报，错误解释转入概念追问', b1.text.includes('浓度'), b1.text);
  ok('同样的自报，不确定给更小台阶', c1.text.includes('物质的量') || c1.text.includes('体积'), c1.text);
  ok('三种回答得到三种不同后续', new Set([a1.text, b1.text, c1.text]).size === 3, [a1.text, b1.text, c1.text]);

  /* 4b. 跨轮证据合并（12-15 复验） */
  const st1 = { verified: undefined, statements: [] };
  const r1 = q.nextProbe(profile.topic, 'condition-missed', profile, '恒容', 1, '', st1);
  const st2 = { verified: r1.verified, statements: r1.statements };
  const r2 = q.nextProbe(profile.topic, 'condition-missed', profile, '恒容时氮气浓度不变。', 2, '', st2);
  ok('第2轮浓度不变 → consistent', r2.verified === 'consistent', r2.verified);
  const st3 = { verified: r2.verified, statements: r2.statements };
  const r3 = q.nextProbe(profile.topic, 'condition-missed', profile, '体积。', 3, '', st3);
  ok('第3轮只答「体积。」保留一致结论', r3.verified === 'consistent', r3.verified);
  const r3b = q.nextProbe(profile.topic, 'condition-missed', profile, '体积不变。', 2, '', st2);
  ok('第3轮答「体积不变。」仍一致', r3b.verified === 'consistent', r3b.verified);
  const mixed = q.nextProbe(profile.topic, 'condition-missed', profile, '体积不变，但氮气浓度增大。', 1, '', { verified: undefined, statements: [] });
  ok('「体积不变但浓度增大」判为混合/需澄清', mixed.signal === 'mixed' && mixed.verified !== 'consistent', [mixed.signal, mixed.verified, mixed.text]);
  const mixed2 = q.nextProbe(profile.topic, 'condition-missed', profile, '体积不变，但氮气浓度增大。', 2, '', st2);
  ok('与上一轮不变说法冲突 → 需澄清', mixed2.verified !== 'consistent' && mixed2.text.includes('对不上'), [mixed2.verified, mixed2.text]);

  const p4 = q.analyzeSubject({ stem: '恒压密闭容器中充入氩气，平衡将', conditions: ['恒压', '充入氩气'] });
  const q4a = q.nextProbe(p4.topic, 'condition-missed', p4, '恒压充入氩气后氮气浓度减小，体积增大。', 1, '', { verified: undefined, statements: [] });
  const q4b = q.nextProbe(p4.topic, 'condition-missed', p4, '体积变大，氮气浓度变小。', 1, '', { verified: undefined, statements: [] });
  const q4c = q.nextProbe(p4.topic, 'condition-missed', p4, '体积增大；氮气浓度减小', 1, '', { verified: undefined, statements: [] });
  ok('恒压 Q4 分句顺序/标点/变大变小都一致', [q4a, q4b, q4c].every((r) => r.verified === 'consistent'), [q4a.verified, q4b.verified, q4c.verified, q4a.text]);

  /* 4c. 原题与变式关系（原题重做 / 换题迁移） */
  const norm = (s) => s.replace(/\s+/g, '').replace(/[，。、；：,.;:]/g, '');
  const sameAsOriginal = (paperQ, pr) =>
    norm(paperQ.stem) === norm(pr.stem) &&
    JSON.stringify(paperQ.options.map((o) => norm(o.text))) === JSON.stringify(pr.options.map((o) => norm(o.text)));
  const duplicates = [];
  for (const item of paper) {
    for (const pid of Object.values(item.practices || {})) {
      const pr = q.practiceById(pid);
      if (pr && sameAsOriginal(item, pr)) duplicates.push(item.no + ':' + pid);
    }
  }
  ok('8 题均不与变式完全相同（无原题重做）', duplicates.length === 0, duplicates);

  /* 4f. 连续「不知道」 */
  const h1 = q.nextProbe(profile.topic, 'condition-missed', profile, '我不知道', 1, '', { hedges: 0 });
  const h2 = q.nextProbe(profile.topic, 'condition-missed', profile, '我不知道', 2, '', { hedges: 1 });
  ok('第一次「不知道」给更小检查点', !h1.closing && h1.text.includes('物质的量'), h1.text);
  ok('第二次「不知道」允许跳过', h2.closing, h2.text);

  /* 4d. 导入指纹匹配 */
  for (const item of paper) {
    const hit = q.findPresetByContent(item.stem, item.options);
    ok('第' + item.no + '题按内容指纹匹配到预置题', !!hit && hit.no === item.no, hit && hit.no);
  }
  const edited = q.findPresetByContent(paper[0].stem + '（改）', paper[0].options);
  ok('改动题干后不再匹配', !edited, edited && edited.no);

  /* 4e. 原题重做 / 换题迁移关系 */
  for (const item of paper) {
    const pr = q.practiceById(Object.values(item.practices || {})[0]);
    if (!pr) continue;
    const rel = q.relationToOriginal({ stem: item.stem, options: item.options }, pr);
    ok('第' + item.no + '题变式关系为换题迁移', rel === '换题迁移', rel);
  }

  /* 5. 预置卷与变式映射一致 */
  for (const item of paper) {
    if (!item.practices) continue;
    const p = q.practiceById(Object.values(item.practices)[0]);
    ok('第' + item.no + '题显式变式可解析', !!p, item.practices);
  }

  return out;
})()`);

console.log(JSON.stringify(result, null, 2).slice(0, 6000));
ws.close();
process.exit(result && result.fail === 0 && !result.error ? 0 : 1);