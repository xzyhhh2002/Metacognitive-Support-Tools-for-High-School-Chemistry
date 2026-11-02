import type { IndependentReflection, Unit } from '../types';

export type ReflectionKey = keyof Omit<IndependentReflection, 'submittedAt' | 'aiFeedback'>;

export const REFLECTION_FIELDS: { key: ReflectionKey; label: string; hint: string; placeholder: string }[] = [
  {
    key: 'mastered',
    label: '我本次真正掌握了什么？',
    hint: '只写你确定能讲清楚、能做对的部分，不用凑数。',
    placeholder: '例如：我现在能自己写出 K 的表达式，也知道了固体不用写进去。',
  },
  {
    key: 'notMastered',
    label: '我还有什么没有掌握？',
    hint: '写得越具体越好：是哪一类题、哪一个条件、哪一步。',
    placeholder: '例如：恒容充惰性气体那类题我还会犹豫；三段式列出来以后，平衡浓度经常代错。',
  },
  {
    key: 'cause',
    label: '我出现问题的主要原因是什么？',
    hint: '注意区分：知识没记住 / 概念混淆 / 读题漏条件 / 策略不当。',
    placeholder: '例如：我一直在背“升温正向移动”，但没想清楚它到底是改变了速率还是改变了 K。',
  },
  {
    key: 'habitGap',
    label: '我原来的学习方式有什么不足？',
    hint: '想想你平时是怎么学这一章的：看讲解、刷题，还是订正？',
    placeholder: '例如：我平时只对答案，错题看完解析就过去了，没有回头想“我当时为什么会这么想”。',
  },
  {
    key: 'nextPlan',
    label: '下一次我准备如何调整？',
    hint: '要具体到动作和时间，不要写“以后要认真”。',
    placeholder: '例如：这周把这一类题找 3 道，先写条件再判断方向；每道题做完在旁边写一句“我为什么选它”。',
  },
];

export interface FieldAnalysis {
  key: ReflectionKey;
  label: string;
  text: string;
  length: number;
  level: 'empty' | 'vague' | 'ok' | 'specific';
  mentionedKcs: string[];
  actionable: boolean;
}

export interface ReflectionAnalysis {
  fields: FieldAnalysis[];
  kcMentioned: string[];
  specificity: number;
  actionableFields: number;
  filledFields: number;
  feedback: string;
}

const ACTION_RE = /重做|再做|整理|列出|写|画|标|对比|练习|复习|找|问|检查|限时|每天|本周|明天|分钟|道题/;
const NUMBER_RE = /\d|一|二|三|两|几/;
const CAUSE_RE = /概念|理解|混淆|记|忘|审题|看错|策略|方法|习惯|没考虑|忽略|套用/;

function levelOf(text: string): FieldAnalysis['level'] {
  const len = text.trim().length;
  if (len === 0) return 'empty';
  if (len < 8) return 'vague';
  if (len < 26) return 'ok';
  return 'specific';
}

export function analyzeReflection(unit: Unit, reflection: Partial<Record<ReflectionKey, string>>): ReflectionAnalysis {
  const fields: FieldAnalysis[] = REFLECTION_FIELDS.map((f) => {
    const text = (reflection[f.key] || '').trim();
    const mentionedKcs = unit.kcs
      .filter((k) => {
        const short = k.name.replace(/[与和的]/g, '');
        return text.includes(k.name) || (short.length >= 3 && text.includes(short));
      })
      .map((k) => k.name);
    return {
      key: f.key,
      label: f.label,
      text,
      length: text.length,
      level: levelOf(text),
      mentionedKcs,
      actionable: text.length >= 12 && ACTION_RE.test(text),
    };
  });

  const filledFields = fields.filter((f) => f.level !== 'empty').length;
  const actionableFields = fields.filter((f) => f.actionable).length;
  const kcMentioned = Array.from(new Set(fields.flatMap((f) => f.mentionedKcs)));
  const weights = { empty: 0, vague: 0.25, ok: 0.65, specific: 1 } as const;
  const specificity = Math.round(
    (fields.reduce((s, f) => s + weights[f.level], 0) / fields.length) * 100,
  );

  const vagueFields = fields.filter((f) => f.level === 'vague' || f.level === 'empty');
  const bestField = [...fields].sort((a, b) => weights[b.level] - weights[a.level])[0];
  const causeField = fields.find((f) => f.key === 'cause');
  const planField = fields.find((f) => f.key === 'nextPlan');

  const parts: string[] = [];
  if (bestField && bestField.level !== 'empty') {
    parts.push(
      `你写得最具体的一处是「${bestField.label.replace(/[？?]/g, '')}」：${clip(bestField.text, 40)}——这句话里有具体的内容，不是空话。`,
    );
  } else {
    parts.push('你这次写得比较短，几乎每一栏都还停留在“感觉”层面，这很正常，先把想到的写下来就好。');
  }

  if (vagueFields.length) {
    parts.push(
      `还比较笼统的是 ${vagueFields
        .slice(0, 2)
        .map((f) => `「${f.label.replace(/[？?]/g, '')}」`)
        .join('、')}。这些地方可以先补一个具体坐标：是哪一道题、哪一个条件、哪一步操作。`,
    );
  }

  const asks: string[] = [];
  if (causeField && !CAUSE_RE.test(causeField.text)) {
    asks.push('你说到了现象，但还没说清原因属于哪一类：是概念本身没建立，还是两个概念混在一起，还是读题时漏了条件？');
  }
  if (planField && !ACTION_RE.test(planField.text)) {
    asks.push('你的调整计划还比较抽象。试着换成“什么时候、做几道、做完写什么”这样的动作。');
  }
  if (kcMentioned.length === 0) {
    asks.push('整段反思里没有出现具体的知识点名称。试着写出一个你最想弄清楚的，比如某个条件、某类计算。');
  }
  if (asks.length === 0) {
    asks.push('你已经把原因和下一步都写得比较实了。最后可以再补一句：如果一周后再做同类题，你用什么来判断自己真的会了？');
  }

  parts.push(`我再留 ${asks.length} 个问题给你，不用现在改，想清楚就行：`);
  asks.forEach((a, i) => parts.push(`${i + 1}. ${a}`));
  parts.push('（以上只是指出可以更具体的位置，你的原文会原样保存，我不会替你改写。）');

  return {
    fields,
    kcMentioned,
    specificity,
    actionableFields,
    filledFields,
    feedback: parts.join('\n'),
  };
}

function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > max ? `“${t.slice(0, max)}…”` : `“${t}”`;
}

/** 结束后的“反思独立性”提示值，仅用于展示，不作为测评结论 */
export function reflectionIndependence(analysis: ReflectionAnalysis): number {
  const base = analysis.specificity * 0.55;
  const action = Math.min(100, (analysis.actionableFields / 2) * 100) * 0.25;
  const kc = Math.min(100, analysis.kcMentioned.length * 50) * 0.2;
  return Math.round(base + action + kc);
}