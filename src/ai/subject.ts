import type { ReviewSubject } from '../types';

/**
 * 从「这道题本身」提取追问需要的信息。
 *
 * 之前所有追问都写死成氮气和氩气，换一道题就露馅了。
 * 这里不靠模型：用题干与条件里出现的物质、条件词做规则提取，
 * 提取不到就退回通用问法，绝不硬套别的题。
 */

export type ReviewTopic =
  | 'inert-v' // 恒容充惰性气体
  | 'inert-p' // 恒压充惰性气体
  | 'volume' // 压缩/扩大体积
  | 'temperature' // 升温/降温
  | 'qk' // 浓度商与平衡常数比较
  | 'dilution' // 溶液稀释（不属于化学平衡）
  | 'unknown';

export interface SubjectProfile {
  topic: ReviewTopic;
  /** 题干中出现的物质，按出现顺序 */
  substances: string[];
  /** 反应物侧的两种物质（用于追问），没有则用“反应物” */
  reactants: string[];
  /** 条件短语，例如 恒容 / 升温 */
  condition: string;
  /** 是否属于化学平衡题（决定有没有可能匹配练习） */
  equilibrium: boolean;
}

const UNICODE_SUB: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
};

export function plainFormula(text: string): string {
  return text.replace(/[₀-₉]/g, (c) => UNICODE_SUB[c] ?? c);
}

/** 常见物质表：匹配时用去下标的写法，输出时保留下标写法 */
const FORMULAS: [plain: string, display: string][] = [
  ['NH3', 'NH₃'],
  ['N2O4', 'N₂O₄'],
  ['NO2', 'NO₂'],
  ['N2', 'N₂'],
  ['H2O', 'H₂O'],
  ['H2SO4', 'H₂SO₄'],
  ['H2', 'H₂'],
  ['SO3', 'SO₃'],
  ['SO2', 'SO₂'],
  ['O2', 'O₂'],
  ['HI', 'HI'],
  ['I2', 'I₂'],
  ['CO2', 'CO₂'],
  ['CO', 'CO'],
  ['HCl', 'HCl'],
  ['NaOH', 'NaOH'],
  ['Fe3O4', 'Fe₃O₄'],
  ['Fe', 'Fe'],
  ['Ar', 'Ar'],
  ['He', 'He'],
];

function findSubstances(text: string): string[] {
  const plain = plainFormula(text);
  const hits: { at: number; display: string }[] = [];
  for (const [p, display] of FORMULAS) {
    // 用边界避免 H2 命中 H2O、CO 命中 CO2
    const re = new RegExp(`(^|[^A-Za-z])${p}(?![0-9A-Za-z])`, 'g');
    let m: RegExpExecArray | null;
    while ((m = re.exec(plain)) !== null) {
      hits.push({ at: m.index, display });
    }
  }
  hits.sort((a, b) => a.at - b.at);
  const out: string[] = [];
  for (const h of hits) {
    if (!out.includes(h.display)) out.push(h.display);
  }
  return out;
}

function reactantSide(stem: string): string[] {
  const idx = stem.search(/⇌|<=>|<->|↔/);
  const left = idx > 0 ? stem.slice(0, idx) : stem;
  const found = findSubstances(left);
  return found.slice(0, 2);
}

export function analyzeSubject(subject: Pick<ReviewSubject, 'stem' | 'conditions'>): SubjectProfile {
  const stem = subject.stem || '';
  const conds = (subject.conditions || []).join(' ');
  const text = `${stem} ${conds}`;
  const plain = plainFormula(text);

  const hasInert = /氩气|氦气|惰性气体|不参与反应|\bAr\b|\bHe\b/.test(plain);
  const constantV = /恒容|体积不变|容积不变/.test(text);
  const constantP = /恒压|压强不变/.test(text);
  const mentionsTemp = /升温|降温|升高温度|降低温度|ΔH|放热|吸热/.test(plain);
  const mentionsVolume = /压缩|体积缩小|体积减半|缩小为|扩大体积/.test(text);
  const mentionsQK = /平衡常数|浓度商|\bQ\b|K\s*[=＝]/.test(plain);
  const isDilution = /稀释|定容至|加水|mol·L|mol\/L|溶液/.test(plain) && !/⇌/.test(text);

  let topic: ReviewTopic = 'unknown';
  if (isDilution) topic = 'dilution';
  else if (hasInert && constantP) topic = 'inert-p';
  else if (hasInert && constantV) topic = 'inert-v';
  else if (mentionsTemp) topic = 'temperature';
  else if (mentionsVolume) topic = 'volume';
  else if (mentionsQK) topic = 'qk';

  const substances = findSubstances(text);
  const reactants = reactantSide(text);
  const condition =
    topic === 'inert-v'
      ? '恒容 + 充入惰性气体'
      : topic === 'inert-p'
        ? '恒压 + 充入惰性气体'
        : topic === 'volume'
          ? '压缩体积'
          : topic === 'temperature'
            ? '改变温度'
            : topic === 'dilution'
              ? '溶液稀释'
              : topic === 'qk'
                ? '浓度商与 K 比较'
                : (subject.conditions[0] ?? '题干条件');

  return {
    topic,
    substances,
    reactants,
    condition,
    equilibrium: topic !== 'dilution' && (topic !== 'unknown' || /平衡|K|浓度商/.test(plain)),
  };
}

/** 追问里指代的物质：优先反应物，其次第一种物质，最后用“反应物” */
export function subjectNoun(profile: SubjectProfile): string {
  return profile.reactants[0] ?? profile.substances[0] ?? '反应物';
}

export function subjectPair(profile: SubjectProfile): string {
  const [a, b] = profile.reactants;
  if (a && b) return `${a} 和 ${b}`;
  return a ?? '反应物';
}

/* ------------------------------------------------------------------ */
/* 「哪一步最没把握」：按题型给选项，未知题型给通用步骤                  */
/* ------------------------------------------------------------------ */

export interface StepOption {
  id: string;
  label: string;
}

/** 通用步骤：题型识别不出来时用它，不假装懂题意 */
export const GENERIC_STEPS: StepOption[] = [
  { id: 'g1', label: '读懂题目：圈出条件与所求' },
  { id: 'g2', label: '找到对应的公式或规律' },
  { id: 'g3', label: '代入计算或推理' },
  { id: 'g4', label: '检查单位、数量级与答案是否合理' },
];

const STEPS_BY_TOPIC: Record<ReviewTopic, StepOption[]> = {
  'inert-v': [
    { id: 's1', label: '读懂条件：恒温、恒容（体积不变）' },
    { id: 's2', label: '判断充入惰性气体后各组分浓度是否变化' },
    { id: 's3', label: '由浓度变化判断平衡移动方向' },
    { id: 's4', label: '排除“总压变大就一定移动”的直觉' },
  ],
  'inert-p': [
    { id: 'p1', label: '读懂条件：恒压（压强不变）' },
    { id: 'p2', label: '判断充入惰性气体后容器体积怎么变' },
    { id: 'p3', label: '由体积变化判断各组分浓度' },
    { id: 'p4', label: '由浓度变化判断平衡移动方向' },
  ],
  volume: [
    { id: 'v1', label: '读懂条件：体积如何改变' },
    { id: 'v2', label: '判断各组分浓度随之怎么变' },
    { id: 'v3', label: '比较浓度商 Q 与平衡常数 K' },
    { id: 'v4', label: '得出平衡移动方向' },
  ],
  temperature: [
    { id: 't1', label: '读懂条件：升温还是降温，ΔH 是正还是负' },
    { id: 't2', label: '判断平衡常数 K 随温度怎么变' },
    { id: 't3', label: '判断平衡向哪一侧移动' },
    { id: 't4', label: '区分“速率变快”和“平衡移动”' },
  ],
  qk: [
    { id: 'q1', label: '确认反应体系、温度与已知量' },
    { id: 'q2', label: '写出表达式或列出变化量' },
    { id: 'q3', label: '代入数值并计算' },
    { id: 'q4', label: '检查单位、指数与数量级' },
  ],
  dilution: [
    { id: 'd1', label: '确定用哪条关系式（如 c₁V₁ = c₂V₂）' },
    { id: 'd2', label: '统一体积单位（mL 与 L）' },
    { id: 'd3', label: '代入数值计算' },
    { id: 'd4', label: '检查结果的数量级与有效数字' },
  ],
  unknown: GENERIC_STEPS,
};

export function stepsFor(topic: ReviewTopic): StepOption[] {
  return STEPS_BY_TOPIC[topic] ?? GENERIC_STEPS;
}

/* ------------------------------------------------------------------ */
/* 知识点：必须和当前题目同源，不能拿化学平衡的清单去套稀释题            */
/* ------------------------------------------------------------------ */

export interface KcOption {
  id: string;
  name: string;
  summary: string;
}

const KC_BY_TOPIC: Record<ReviewTopic, KcOption[]> = {
  'inert-v': [
    { id: 'eq-shift', name: '浓度对平衡的影响', summary: '判断平衡移动，先看参与反应气体的浓度' },
    { id: 'eq-rate-vs-shift', name: '速率变化与平衡移动的区分', summary: '速率变化不等于平衡移动' },
  ],
  'inert-p': [
    { id: 'eq-shift', name: '压强对平衡的影响', summary: '先判断体积怎么变，再落到浓度' },
    { id: 'eq-rate-vs-shift', name: '速率变化与平衡移动的区分', summary: '先看体积与浓度，再谈移动' },
  ],
  volume: [
    { id: 'eq-shift', name: '压强（体积）对平衡的影响', summary: '体积改变 → 浓度改变 → 平衡移动' },
    { id: 'eq-qk', name: '浓度商 Q 与平衡常数 K', summary: '比较 Q 与 K 判断移动方向' },
  ],
  temperature: [
    { id: 'eq-shift', name: '温度对平衡的影响', summary: '温度改变会同时影响速率与平衡' },
    { id: 'eq-k-meaning', name: '平衡常数与温度的关系', summary: 'K 只随温度改变' },
  ],
  qk: [
    { id: 'eq-qk', name: '浓度商 Q 与平衡常数 K', summary: 'Q<K 正向，Q>K 逆向' },
    { id: 'eq-kcalc', name: '平衡常数的计算', summary: '按平衡浓度代入表达式' },
  ],
  dilution: [
    { id: 'c-molar', name: '物质的量浓度', summary: 'c = n / V，单位 mol·L⁻¹' },
    { id: 'c-dilution', name: '溶液稀释规律', summary: '稀释前后溶质的物质的量不变：c₁V₁ = c₂V₂' },
    { id: 'c-unit', name: '体积单位换算', summary: 'mL 与 L 相差 1000 倍' },
  ],
  unknown: [],
};

export function kcsFor(topic: ReviewTopic): KcOption[] {
  return KC_BY_TOPIC[topic] ?? [];
}

/** 化学平衡类题目才用单元题库里的知识点，其他题型不混用 */
export function isEquilibriumTopic(topic: ReviewTopic): boolean {
  return topic === 'inert-v' || topic === 'inert-p' || topic === 'volume' || topic === 'temperature' || topic === 'qk';
}

/** 把存下来的步骤 id 还原成可读文字（支持“自己填写”与“记不清”） */
export function stepLabel(topic: ReviewTopic, stepId: string, note: string): string {
  if (stepId === 'unknown') return '记不清是哪一步';
  if (stepId === 'custom') return note.trim() ? `自己填写：${note.trim()}` : '自己填写（未填内容）';
  const found = stepsFor(topic).find((s) => s.id === stepId);
  return found?.label ?? (note.trim() || '未填写');
}