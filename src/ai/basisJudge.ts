import type { Dir, JudgementSpec, PracticeItem } from '../data/practice';

/**
 * 题目级理由判定。
 *
 * 设计要点（针对“同一条规则套所有情境”导致的误判）：
 * 1. 先把学生的句子切成小句，再逐句找“变量 + 方向 + 否定”；
 * 2. 每个变式自带 expected，方向不符才算 opposite；
 * 3. 只提到结论、没给出必要依据时判 incomplete；
 * 4. 含糊、自相矛盾、规则读不懂时判 uncertain —— 不肯定也不否定。
 *
 * 四个状态：clear / opposite / incomplete / uncertain。
 */

export type BasisVerdict = 'clear' | 'opposite' | 'incomplete' | 'uncertain';

export interface BasisResult {
  verdict: BasisVerdict;
  /** 给学生看的一句话（不贴标签、不评价能力） */
  label: string;
  needsCheck: boolean;
  /** 命中的变量方向，用于教师端与调试 */
  stated: { variable: string; dir: Dir; negated: boolean }[];
}

const VAR_PATTERNS: { key: string; re: RegExp }[] = [
  { key: 'volume', re: /体积|容积/ },
  { key: 'concentration', re: /浓度/ },
  { key: 'amount', re: /物质的量|摩尔数/ },
  { key: 'pressure', re: /压强|压力|分压/ },
  { key: 'temperature', re: /温度|升温|降温/ },
  { key: 'color', re: /颜色|变深|变浅/ },
  { key: 'k', re: /平衡常数|\bK\b/ },
  { key: 'q', re: /浓度商|\bQ\b/ },
  { key: 'shift', re: /平衡|移动|正向|逆向|右移|左移/ },
];

const DIR_WORDS: { re: RegExp; dir: Dir }[] = [
  { re: /升温|升高温度/, dir: 'up' },
  { re: /降温|降低温度/, dir: 'down' },
  { re: /增大|变大|升高|增加|变深|加深|提高|增多/, dir: 'up' },
  { re: /减小|变小|降低|减少|变浅|下降|减少/, dir: 'down' },
  { re: /不移动|没有移动|没移动|不改变|保持不变/, dir: 'same' },
  { re: /不变|没变|没有变|未变/, dir: 'same' },
  { re: /正向|向右|正反应方向|右移/, dir: 'forward' },
  { re: /逆向|向左|逆反应方向|左移/, dir: 'reverse' },
];

const NEGATION = /(不|没有|没|未|并非|并不|不会|不再|不是)$/;
const HEDGE = /不确定|不清楚|说不好|大概|也许|可能|好像是|应该是|只记得|忘了|记不清|拿不准|不知道/;

function splitClauses(text: string): string[] {
  return text
    .split(/[，。；;！!？?、\n]/)
    .flatMap((s) => s.split(/但|但是|可是|然而|不过|而/))
    .map((s) => s.trim())
    .filter(Boolean);
}

function findDirection(clause: string): { dir: Dir; negated: boolean } | null {
  for (const w of DIR_WORDS) {
    const m = clause.match(w.re);
    if (!m || m.index === undefined) continue;
    const before = clause.slice(Math.max(0, m.index - 3), m.index);
    const negated = NEGATION.test(before) || /(并没有|没有|未)/.test(before);
    let dir = w.dir;
    if (negated) {
      if (dir === 'up') dir = 'down';
      else if (dir === 'down') dir = 'up';
      else if (dir === 'forward') dir = 'reverse';
      else if (dir === 'reverse') dir = 'forward';
    }
    return { dir, negated };
  }
  return null;
}

/** 逐句抽取“变量 → 方向” */
export function parseStatements(text: string): { variable: string; dir: Dir; negated: boolean }[] {
  const out: { variable: string; dir: Dir; negated: boolean }[] = [];
  for (const clause of splitClauses(text)) {
    const dir = findDirection(clause);
    if (!dir) continue;
    const vars = VAR_PATTERNS.filter((v) => v.re.test(clause)).map((v) => v.key);
    // 一个句子里可能同时出现“体积增大、浓度减小”，按出现顺序分别绑定
    for (const v of vars) {
      out.push({ variable: v, dir: dir.dir, negated: dir.negated });
    }
  }
  return out;
}

const VAR_LABEL: Record<string, string> = {
  volume: '体积',
  concentration: '浓度',
  pressure: '压强',
  temperature: '温度',
  color: '颜色',
  k: '平衡常数',
  q: '浓度商',
  shift: '平衡移动方向',
};

const DIR_LABEL: Record<Dir, string> = {
  up: '增大/变深',
  down: '减小/变浅',
  same: '不变',
  forward: '正反应方向',
  reverse: '逆反应方向',
  none: '不移动',
};

/** 方向类判定 */
function judgeDirection(spec: JudgementSpec, text: string): BasisResult {
  const expected = spec.expected ?? {};
  const stated = parseStatements(text);
  const hedge = HEDGE.test(text);

  if (!stated.length) {
    if (hedge) {
      return { verdict: 'uncertain', label: '这句话里没有能核对的判断，先对照解析自己检查一次', needsCheck: true, stated };
    }
    return {
      verdict: 'incomplete',
      label: '依据不足：还没写出关键变量怎么变，补一句“体积、浓度、平衡方向”中的至少两项',
      needsCheck: true,
      stated,
    };
  }

  // 同一变量给出相反方向 → 前后矛盾
  const byVar = new Map<string, Set<Dir>>();
  for (const s of stated) {
    if (!byVar.has(s.variable)) byVar.set(s.variable, new Set());
    byVar.get(s.variable)!.add(s.dir);
  }
  for (const [v, dirs] of byVar) {
    if (dirs.size > 1 && !(dirs.has('same') && dirs.size === 1)) {
      return {
        verdict: 'uncertain',
        label: `你对「${VAR_LABEL[v] ?? v}」给了两个不同说法，先比较一下哪一句成立`,
        needsCheck: true,
        stated,
      };
    }
  }

  // 与预期方向冲突
  const mismatches: string[] = [];
  for (const s of stated) {
    const exp = (expected as Record<string, Dir | undefined>)[s.variable];
    if (!exp) continue;
    const ok = exp === s.dir || (exp === 'none' && s.dir === 'same');
    if (!ok) {
      mismatches.push(`${VAR_LABEL[s.variable] ?? s.variable}：你写的是「${DIR_LABEL[s.dir]}」`);
    }
  }
  if (mismatches.length) {
    const mis = spec.misconceptions?.find((m) => m.re.test(text));
    return {
      verdict: 'opposite',
      label: mis ? `这句话和事实相反：${mis.label}` : `这句话和本题事实相反：${mismatches.join('；')}`,
      needsCheck: true,
      stated,
    };
  }

  const matched = new Set(
    stated
      .filter((s) => {
        const exp = (expected as Record<string, Dir | undefined>)[s.variable];
        return !!exp && (exp === s.dir || (exp === 'none' && s.dir === 'same'));
      })
      .map((s) => s.variable),
  );
  const need = spec.minLinked ?? 2;
  const coreCovered = Object.keys(expected).some((k) => matched.has(k));

  if (hedge && matched.size < need) {
    return { verdict: 'uncertain', label: '你还不太确定，先对照解析检查自己写的那一步', needsCheck: true, stated };
  }
  if (matched.size >= need && coreCovered) {
    return { verdict: 'clear', label: '理由和本题的变化方向一致', needsCheck: false, stated };
  }
  if (matched.size > 0) {
    return {
      verdict: 'incomplete',
      label: '依据不足：还缺关键一步，把“条件 → 浓度 → 平衡”之间的关系接上',
      needsCheck: true,
      stated,
    };
  }
  return { verdict: 'uncertain', label: '还看不出你的判断依据，先对照解析自己检查一次', needsCheck: true, stated };
}

/** 从「K/≈/结果」后面取最后的数值，作为学生给出的最终结果 */
function extractStatedResult(text: string): number | null {
  const re =
    /(K|k|≈|结果|答案|算得|得到|得|=|＝)(?:\s*(?:约|约为|约等于|等于|为|得|得到|算得))*\s*(?:[=＝≈])?\s*((?:\d+)(?:\.\d+)?)/g;
  let last: number | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const n = Number(m[2]);
    if (Number.isFinite(n)) last = n;
  }
  return last;
}

/** 推理类判定（判断题 / 计算题 / 工业条件） */
function judgeReasoning(spec: JudgementSpec, text: string): BasisResult {
  const t = text.trim();
  if (!t) {
    return { verdict: 'incomplete', label: '还没有写依据', needsCheck: true, stated: [] };
  }
  const mis = spec.misconceptions?.find((m) => m.re.test(t));
  if (mis) {
    return { verdict: 'opposite', label: `这句话和事实相反：${mis.label}`, needsCheck: true, stated: [] };
  }
  const contra = spec.contradictions?.find((m) => m.re.test(t));
  if (contra) {
    return { verdict: 'opposite', label: `这句话和事实相反：${contra.label}`, needsCheck: true, stated: [] };
  }
  if (spec.expectedResult) {
    const stated = extractStatedResult(t);
    if (stated !== null) {
      const { value, tolerance, label } = spec.expectedResult;
      if (Math.abs(stated - value) > tolerance) {
        return {
          verdict: 'opposite',
          label: `你给出的结果 ${stated} 与正确的 ${label} 不一致，先检查消耗量和平衡浓度`,
          needsCheck: true,
          stated: [],
        };
      }
    }
  }
  const badNum = spec.forbiddenNumbers?.find((n) => t.includes(n));
  if (badNum) {
    return {
      verdict: 'opposite',
      label: `这里的数值和正确答案冲突（${badNum}）。先核对消耗量与平衡浓度，再代入 K。`,
      needsCheck: true,
      stated: [],
    };
  }
  const groups = spec.mustMention ?? [];
  const hits = groups.map((g) => g.some((w) => t.includes(w)));
  const hit = hits.filter(Boolean).length;
  const need = spec.minGroups ?? 2;
  if (HEDGE.test(t) && hit < need) {
    return { verdict: 'uncertain', label: '你还不太确定，先对照解析检查你的推理链', needsCheck: true, stated: [] };
  }
  if (hit >= need) {
    const missingCore = (spec.coreGroups ?? []).filter((i) => !hits[i]);
    if (missingCore.length > 0) {
      return {
        verdict: 'incomplete',
        label: '只写出了结论，还缺关键依据（例如消耗量、平衡浓度或判据），补上一句',
        needsCheck: true,
        stated: [],
      };
    }
    return { verdict: 'clear', label: '关键依据说到了', needsCheck: false, stated: [] };
  }
  if (hit === 1) {
    return { verdict: 'incomplete', label: '提到了一点，但推理链还没接上，补上另一环', needsCheck: true, stated: [] };
  }
  return { verdict: 'uncertain', label: '还看不出你的判断依据，先对照解析自己检查一次', needsCheck: true, stated: [] };
}

export function judgePracticeBasis(practice: PracticeItem, text: string): BasisResult {
  return practice.judgement.kind === 'direction'
    ? judgeDirection(practice.judgement, text)
    : judgeReasoning(practice.judgement, text);
}

/** 教师端与测试用：按变式 id 判定 */
export function judgeForPractice(practice: PracticeItem | null, text: string): BasisResult {
  if (!practice) {
    return { verdict: 'uncertain', label: '这道题暂无匹配的判定规则', needsCheck: true, stated: [] };
  }
  return judgePracticeBasis(practice, text);
}