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