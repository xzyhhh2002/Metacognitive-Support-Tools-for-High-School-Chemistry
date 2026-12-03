/**
 * 把纯文本里的化学式还原成带下标的写法。
 *
 * 用途：PDF 文字层和 OCR 都会把 N₂ 压成 N2。
 * 只处理一张白名单，并且要求“元素符号 + 数字”完整匹配，
 * 不做通用替换，避免把 2H、H2O2 里的数字误判。
 */
const MAP: [RegExp, string][] = [
  // 用前后不挨字母的边界，而不是 \b：
  // “3H2”“2NH3” 前面是数字，\b 不成立，会漏掉系数后的化学式。
  [/(?<![A-Za-z])N2O4(?![0-9A-Za-z])/g, 'N₂O₄'],
  [/(?<![A-Za-z])Fe3O4(?![0-9A-Za-z])/g, 'Fe₃O₄'],
  [/(?<![A-Za-z])H2SO4(?![0-9A-Za-z])/g, 'H₂SO₄'],
  [/(?<![A-Za-z])NH3(?![0-9A-Za-z])/g, 'NH₃'],
  [/(?<![A-Za-z])NO2(?![0-9A-Za-z])/g, 'NO₂'],
  [/(?<![A-Za-z])SO2(?![0-9A-Za-z])/g, 'SO₂'],
  [/(?<![A-Za-z])SO3(?![0-9A-Za-z])/g, 'SO₃'],
  [/(?<![A-Za-z])CO2(?![0-9A-Za-z])/g, 'CO₂'],
  [/(?<![A-Za-z])H2O(?![0-9A-Za-z])/g, 'H₂O'],
  [/(?<![A-Za-z])N2(?![0-9A-Za-z])/g, 'N₂'],
  [/(?<![A-Za-z])H2(?![0-9A-Za-z])/g, 'H₂'],
  [/(?<![A-Za-z])O2(?![0-9A-Za-z])/g, 'O₂'],
  [/(?<![A-Za-z])I2(?![0-9A-Za-z])/g, 'I₂'],
  [/(?<![A-Za-z])Cl2(?![0-9A-Za-z])/g, 'Cl₂'],
];

export function prettifyFormulas(text: string): string {
  let out = text;
  for (const [re, to] of MAP) out = out.replace(re, to);
  // 已经带下标的不要重复处理（上面用的是普通数字，不会命中下标字符）
  return out;
}

/** 文本里是否含有可识别的化学式（用于界面提示） */
export function hasFormula(text: string): boolean {
  return MAP.some(([re]) => {
    re.lastIndex = 0;
    return re.test(text);
  });
}