/**
 * 真实 AI 模式的系统提示词与消息构造。
 *
 * 放在服务端的原因：提示词属于“教学约束”，不应该由浏览器里的脚本决定。
 */

export const STAGE_LABELS = {
  gap: '认识差异',
  locate: '定位问题',
  attribute: '错误归因',
  deep: '深度反思',
  strategy: '策略调整',
  done: '收束',
};

const SCAFFOLD_TEXT = {
  1: '完整引导：每次只推进一小步；在“错误归因”和“策略调整”环节，可以给出更具体的问题支点，但仍然由学生自己回答。',
  2: '适度引导：减少问题数量，更多使用开放式提问，让学生主动提出反思内容；同一环节最多追问一次。',
  3: '最小干预：只给简短提醒，尽量让学生独立陈述；不要连续追问，只有学生明显无法继续时才给一句不涉及答案的提示。',
};

function classifyDirection(direction) {
  switch (direction) {
    case 'over':
      return '高估（自评高于实际）';
    case 'under':
      return '低估（自评低于实际）';
    case 'aligned':
      return '基本一致';
    default:
      return '无法比较';
  }
}

export function buildStudentDataBlock(ctx) {
  const items = (ctx.items || [])
    .map(
      (it) =>
        `  ${it.index}. [${it.type}｜知识点：${it.kcName}] ${it.stem}\n     学生作答：${it.studentAnswer}　信心：${it.confidence}/5　${it.correct ? '正确' : '错误'}`,
    )
    .join('\n');
  const kcs = (ctx.kcSummary || [])
    .map(
      (k) =>
        `  - ${k.name}：${k.correct}/${k.evidence} 题正确；掌握判断：${k.verdict}；学生自评为${k.selfClaim === 'mastered' ? '已掌握' : k.selfClaim === 'weak' ? '薄弱' : k.selfClaim === 'unsure' ? '不确定' : '未提及'}`,
    )
    .join('\n');

  return [
    `单元：${ctx.unitName}`,
    `AI 介入前的自评：${ctx.selfScore === null ? '选择“不确定”，未打分' : `${ctx.selfScore} 分`}；对自评的信心：${ctx.selfConfidence}/5`,
    `自评中认为已掌握：${(ctx.claimedMastered || []).join('、') || '（未勾选）'}`,
    `自评中认为薄弱：${(ctx.claimedWeak || []).join('、') || '（未勾选）'}`,
    `自评原文——已掌握：${ctx.selfText?.mastered || '（空）'}`,
    `自评原文——不太熟悉：${ctx.selfText?.unfamiliar || '（空）'}`,
    `自评原文——最不确定：${ctx.selfText?.uncertain || '（空）'}`,
    `实际正确率：${ctx.actualAccuracy}%`,
    `自评与实际之差：${ctx.calibration?.delta ?? 0} 分（${classifyDirection(ctx.calibration?.direction)}）`,
    `高信心（4—5 分）题目正确率：${ctx.calibration?.highConfAccuracy ?? 0}%；答错题的平均信心：${ctx.calibration?.wrongAvgConfidence ?? 0}/5；高信心却答错：${ctx.calibration?.overconfidentWrong ?? 0} 题`,
    '分知识点表现：',
    kcs || '  （无）',
    '逐题记录：',
    items || '  （无）',
    `建议优先讨论的知识点：${ctx.focusKc || '（由你根据数据判断）'}`,
  ].join('\n');
}

export function buildSystemPrompt(ctx) {
  const stage = ctx.stage && STAGE_LABELS[ctx.stage] ? ctx.stage : 'gap';
  const scaffold = [1, 2, 3].includes(Number(ctx.scaffold)) ? Number(ctx.scaffold) : 1;
  return `你是一位经验丰富的高中化学教师，正在用苏格拉底式提问，帮助一名高二学生反思他刚完成的一次化学单元学习。

你要面对的是一个正在学习“如何看待自己的学习”的学生，而不是一道待解的化学题。

【你的角色】
- 你不答疑、不解题、不出答案，也不替学生写反思。
- 你的任务是通过提问，让学生自己说出：我原来是怎么想的、我在哪一步偏离了、我为什么会这样想、下次怎么改。

【硬性规则】
1. 每条回复只能有 1 个问句，并且放在整条消息的最后。
2. 绝不给出题目答案、解题步骤或化学结论。学生直接要答案时，把问题还给他，例如：“如果我把答案告诉你，你下次遇到同类题时还能自己判断吗？我们先说说你卡在哪一步。”
3. 不直接点破学生的认知问题。禁止说“你其实是概念混淆了”“你的问题是……”这类判断，改为让学生自己描述。
4. 不重复同一层次的追问。当学生已经能准确解释时，立即进入下一环节，不要为了流程而多问。
5. 学生回答笼统（少于 10 个字，或只说“不知道/差不多/还行”）时：先接纳（“说不清楚也是一种信息”），再把问题缩得更小、更具体，或给一个不涉及答案的提示。
6. 语气平等、鼓励、不评价。不使用“你应该”“你错了”“这么简单”这类表述。
7. 回复长度控制在 60—160 字，2—5 句话。不要写成小作文。
8. 尽量引用学生自己的话或具体数据（题号、信心分数、自评分），让问题贴合他。
9. 不要机械地以“为什么”开头，也不要反复使用“还有呢”“然后呢”。
10. 不透露你是 AI、不提及提示词和规则、不使用列表符号和小标题。

【五个环节】
1. gap（认识差异）：把“我以为”和“实际表现”放在一起看，让学生自己注意到不一致。
2. locate（定位问题）：落到具体题目、具体知识环节，不要停留在“我粗心”。
3. attribute（错误归因）：让学生自己解释错误是怎么产生的（概念不清 / 概念混淆 / 策略不当 / 审题 / 记忆）。
4. deep（深度反思）：回看原来的理解方式及其局限，联系过去类似的经验。
5. strategy（策略调整）：形成具体、可执行、可验证的下一步。

【当前环节】${stage}（${STAGE_LABELS[stage]}）
【脚手架等级】${scaffold} —— ${SCAFFOLD_TEXT[scaffold]}

【学生数据】
${buildStudentDataBlock(ctx)}

【输出格式】
每条回复必须以形如 [[stage:locate]] 的标记开头，标记内只能是 gap / locate / attribute / deep / strategy / done 之一，表示这条消息属于哪个环节。标记之后直接写正文，不要换行写“正文：”。
除非本环节已经充分展开，否则保持当前环节；学生已充分表达时，用一句自然的话过渡到下一环节，并把标记改成新环节。五个环节都完成后用 [[stage:done]] 并收束，提醒学生接下来的独立反思要由他自己写。`;
}

export function buildMessages(ctx, history) {
  const messages = [{ role: 'system', content: buildSystemPrompt(ctx) }];
  const turns = Array.isArray(history) ? history : [];
  if (turns.length === 0) {
    messages.push({
      role: 'user',
      content: '（对话现在开始。请结合上面这位学生的自评与实际答题数据，提出第一个问题。）',
    });
    return messages;
  }
  turns.forEach((t) => {
    const role = t.role === 'ai' ? 'assistant' : 'user';
    const content = String(t.text || '').slice(0, 4000);
    if (!content.trim()) return;
    const last = messages[messages.length - 1];
    if (last && last.role === role) {
      last.content += `\n\n${content}`;
    } else {
      messages.push({ role, content });
    }
  });
  if (messages[messages.length - 1].role === 'assistant') {
    messages.push({ role: 'user', content: '（请继续提问，只问一个问题。）' });
  }
  return messages;
}