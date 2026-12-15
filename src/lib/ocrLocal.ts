import type { OcrFields } from '../ai/ocr';

/**
 * 浏览器本地 OCR（零付费方案）。
 *
 * 用 Tesseract.js 在浏览器里跑中文+英文识别，语言数据与 wasm 全部内置在
 * `public/ocr/`，不访问任何在线服务，也不产生 API 费用。
 *
 * 已知局限（已用合成样张实测，见 README）：
 * - 化学式下标 N₂、H₂ 会被读成 N2、H2 或 Nz、Hz；
 * - 平衡箭头 ⇌ 常被读成 ⇄、=、~、或直接丢失；
 * - 图表、坐标轴、表格几乎无法还原，只能靠原图人工核对。
 * 因此识别结果一律进入“核对/修正”界面，不直接作为题干使用。
 */

/**
 * 资源基址必须是**绝对 URL**：tesseract 的 worker 内部会以自身位置解析相对路径，
 * 传 './ocr' 会变成 /ocr/ocr/... 而 404。这里按当前文档地址展开一次。
 */
const BASE = (() => {
  const raw = import.meta.env.BASE_URL || '/';
  try {
    return new URL(raw, window.location.href).href.replace(/\/?$/, '/');
  } catch {
    return '/';
  }
})();

let workerPromise: Promise<unknown> | null = null;
let loading = false;

/** 初始化/识别各阶段日志，便于在页面里诊断（测试脚本也读它） */
export interface OcrTrace {
  at: number;
  status: string;
  progress: number;
}
const trace: OcrTrace[] = [];
function pushTrace(status: string, progress = 0) {
  trace.push({ at: Date.now(), status, progress });
  if (trace.length > 40) trace.shift();
  if (typeof window !== 'undefined') {
    (window as unknown as { __ocrTrace?: OcrTrace[] }).__ocrTrace = trace;
  }
}
export function getOcrTrace(): OcrTrace[] {
  return trace.slice();
}

export interface LocalOcrResult {
  text: string;
  confidence: number;
  /** 结构化拆分结果，学生仍需逐项核对 */
  fields: OcrFields;
  /** 识别耗时（毫秒） */
  elapsedMs: number;
  /** 命中的可疑项，用于界面提示 */
  flags: string[];
}

/** 预热：学生打开上传页时就开始加载模型，减少等待 */
export function warmupLocalOcr(): void {
  if (workerPromise || loading) return;
  loading = true;
  void getWorker().catch(() => {
    workerPromise = null;
    loading = false;
  });
}

function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

async function getWorker() {
  if (workerPromise) return workerPromise;
  workerPromise = (async () => {
    pushTrace('import-lib');
    const { createWorker } = await import('tesseract.js');
    pushTrace('creating-worker');
    const worker = await withTimeout(
      createWorker(['chi_sim', 'eng'], 1, {
        workerPath: `${BASE}ocr/worker.min.js`,
        corePath: `${BASE}ocr`,
        langPath: `${BASE}ocr`,
        // 注意：GitHub Pages 会给 .gz 自动加 Content-Encoding: gzip，
        // 浏览器已经解压过一次，tesseract 再解压就会失败。
        // 因此这里托管未压缩的 .traineddata，并关闭 gzip。
        gzip: false,
        cacheMethod: 'none',
        logger: (m: { status?: string; progress?: number }) => pushTrace(m.status || 'log', m.progress || 0),
      }),
      90000,
      '识别引擎初始化超时（90 秒）。可能是模型文件下载失败，或当前网络无法加载 15 MB 的识别资源。',
    );
    pushTrace('worker-ready');
    return worker;
  })();
  workerPromise.catch(() => {
    workerPromise = null;
    loading = false;
  });
  return workerPromise;
}

/** 预处理：放大 + 灰度 + 对比度拉伸，明显提升小字号题干的识别率 */
function preprocess(image: string, upscale = 2): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(upscale, Math.max(1, 2400 / Math.max(img.width, img.height)));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        resolve(image);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const px = data.data;
      // 灰度 + 对比度拉伸（简单的线性映射，避免依赖第三方库）
      let min = 255;
      let max = 0;
      const gray = new Uint8ClampedArray(px.length / 4);
      for (let i = 0, j = 0; i < px.length; i += 4, j += 1) {
        const g = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) | 0;
        gray[j] = g;
        if (g < min) min = g;
        if (g > max) max = g;
      }
      const span = Math.max(1, max - min);
      for (let i = 0, j = 0; i < px.length; i += 4, j += 1) {
        const v = ((gray[j] - min) / span) * 255;
        px[i] = v;
        px[i + 1] = v;
        px[i + 2] = v;
      }
      ctx.putImageData(data, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(image);
    img.src = image;
  });
}

/**
 * 中文 OCR 的通用后处理：
 * 1) Tesseract 会在汉字之间插空格，先压掉；
 * 2) 化学式里常见的“下标被读成 , . : ; ”统一纠正（这是实测最高频的错误）；
 * 3) 方程式里的 = / → 不自动改成 ⇌，只标记，让学生对照原图。
 */
const FORMULA_FIXES: [RegExp, string][] = [
  // 注意：不能用 \b —— “3H,”“2NH:” 这类前面紧跟数字的情形没有词边界。
  // 先处理多字母式样，再处理单字母，避免 NH3 被拆成 N + H3。
  [/(\d?)NH[,，.。:：;；]/g, '$1NH₃'],
  [/(\d?)NO[,，.。:：;；]/g, '$1NO₂'],
  [/(\d?)SO[,，.。:：;；]/g, '$1SO₂'],
  [/(\d?)CO[,，.。:：;；]/g, '$1CO₂'],
  [/(\d?)N[,，.。:：;；](?=\s*[\(\（+]|\s*$|\s*[，。、])/g, '$1N₂'],
  [/(\d?)H[,，.。:：;；](?=\s*[\(\（+]|\s*$|\s*[，。、])/g, '$1H₂'],
  [/(\d?)O[,，.。:：;；](?=\s*[\(\（+]|\s*$)/g, '$1O₂'],
  [/(\d?)I[,，.。:：;；](?=\s*[\(\（+]|\s*$)/g, '$1I₂'],
];

function tidy(text: string): string {
  let t = text;
  // 汉字之间的空格（Tesseract 中文识别的典型产物）
  t = t.replace(/([\u4e00-\u9fa5])[ \t]+(?=[\u4e00-\u9fa5])/g, '$1');
  // 数字/字母与汉字之间的多余空格保留一个
  t = t.replace(/[ \t]{2,}/g, ' ');
  // 中文标点前后的空格
  t = t.replace(/\s+([，。；：、？！）])/g, '$1').replace(/([（])\s+/g, '$1');
  for (const [re, to] of FORMULA_FIXES) t = t.replace(re, to);
  return t;
}

/** 把 OCR 纯文本按行整理成题干 / 选项 / 条件 */
export function structureText(raw: string): { fields: OcrFields; flags: string[] } {
  const text = tidy(raw)
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  const optionLine = /^[（(]?\s*([A-D])\s*[)）.、．:：]?\s*(.+)$/;
  /** 选项字母被识别丢失时，行首常只剩标点 */
  const lostKeyLine = /^[，,、.。:：]\s*(.+)$/;
  const options: { key: string; text: string }[] = [];
  const stemLines: string[] = [];
  const flags: string[] = [];

  for (const line of lines) {
    const m = line.match(optionLine);
    if (m && m[2] && m[2].length >= 2 && !/^[对错]/.test(m[2])) {
      options.push({ key: m[1], text: m[2].replace(/^[，,、.。:：\s]+/, '').trim() });
      continue;
    }
    const lost = line.match(lostKeyLine);
    if (lost && lost[1].length >= 4 && /平衡|移动|浓度|增大|减小|不变/.test(lost[1])) {
      options.push({ key: 'ABCD'[options.length] ?? 'A', text: lost[1].replace(/^[，,、.。:：\s]+/, '').trim() });
      continue;
    }
    stemLines.push(line);
  }

  if (options.length && !/^[A-D]$/.test(options[0].key)) {
    flags.push('选项字母可能没有识别出来，已按 A、B、C、D 顺序补上，请核对');
  }

  // 条件：先压掉空格再匹配，避免“恒 容”这类分词导致漏判
  const CONDITIONS = [
    '恒温',
    '恒容',
    '恒压',
    '密闭容器',
    '体积不变',
    '压强不变',
    '温度不变',
    '充入',
    '达到平衡',
    '已达平衡',
    'ΔH',
    '放热',
    '吸热',
    '催化剂',
  ];
  const joined = stemLines.join('');
  const conditions = CONDITIONS.filter((c) => joined.includes(c));

  // 多道题被一起识别时，只保留第一题，并提示。
  // OCR 常把题号写成 “10，” 甚至 “10，同温下”，所以按“行首数字+分隔符”判断。
  const stemMarks = stemLines
    .map((l, i) => ({ no: Number((l.match(/^\s*(\d{1,2})\s*[.、．,，]/) || [])[1] || 0), i }))
    .filter((m) => m.no >= 1 && m.no <= 60);
  if (stemMarks.length > 1 && stemMarks[0].no + 1 === stemMarks[1].no) {
    const secondIdx = stemMarks[1].i;
    const dropped = stemLines.length - secondIdx;
    stemLines.splice(secondIdx);
    flags.push(`图片里似乎不只一道题，已保留第 ${stemMarks[0].no} 题，其余 ${dropped} 行未纳入`);
  }

  if (/[⇌⇄]/.test(raw)) {
    flags.push('识别到了平衡箭头，请核对其方向（⇌ 与 ⇄ 含义不同）');
  } else if (/[=＝~≈→]/.test(raw) && /[A-Za-z]\s*\+/.test(raw)) {
    flags.push('方程式里的平衡箭头被识别成了 = 或 →，请对照原图改成 ⇌');
  }
  if (/N[,，.。:：;；]|H[,，.。:：;；]|NH[,，.。:：;；]/.test(raw)) {
    flags.push('化学式下标识别有误（如 N₂ 被读成 N,），已按常见式样自动纠正，仍需你确认');
  }
  if (/Ar|氩/.test(raw) && /氧气|氧/.test(raw)) {
    flags.push('稀有气体名称可能识别错（氩气 Ar 被读成氧气），请务必核对');
  }
  if (/图|表|坐标|纵轴|横轴|曲线/.test(raw)) {
    // 坐标轴标签、图注这类行不该混进题干；原文仍可在“查看原始识别文本”里看到
    const chartLine = /^(时间|c\s*\/|c\(|浓度\s*\/|温度\s*\/|图\s*\d|表\s*\d|注[:：])/;
    const kept = stemLines.filter((l) => !chartLine.test(l.trim()));
    if (kept.length < stemLines.length) {
      stemLines.length = 0;
      stemLines.push(...kept);
      flags.push('坐标轴/图注文字已从题干中移出，图表本身无法识别，请对照原图');
    } else {
      flags.push('题干提到图表，图表内容无法识别，请对照原图');
    }
  }
  if (/mol/.test(raw)) {
    flags.push('浓度单位里的 · 与上标可能丢失，请核对 mol·L⁻¹');
  }
  // 高中化学题里极端罕见的单位组合，通常是 OCR 把 mL 读成了 nL / μL
  const oddUnits = [
    ...raw.matchAll(/(\d+(?:\.\d+)?)\s*(nL|μL|uL|nmol|μmol|ng|pg|fmol)(?![A-Za-z])/g),
  ].map((m) => `${m[1]} ${m[2]}`);
  if (oddUnits.length) {
    const hint = oddUnits
      .slice(0, 3)
      .map((u) => (/\s(nL|μL|uL)$/.test(u) ? `${u}（是否应为 mL 或 L？）` : `${u}（是否应为 mol 或 mmol？）`))
      .join('、');
    flags.push(`识别到疑似异常单位：${hint}，请对照原图重点核对`);
  }

  return {
    fields: {
      stem: stemLines.join('\n').trim(),
      options,
      conditions,
      equations: lines.filter((l) => /[A-Za-z]\s*\+.*[⇌⇄=→]/.test(l)),
      kcHints: [],
      uncertain: flags.length ? ['题干与化学式'] : [],
      notes: flags.join('；'),
    },
    flags,
  };
}

export async function recognizeLocal(imageDataUrl: string): Promise<LocalOcrResult> {
  const started = Date.now();
  pushTrace('recognize-start');
  const worker = (await getWorker()) as {
    recognize: (img: string) => Promise<{ data: { text: string; confidence: number } }>;
  };
  const prepared = await preprocess(imageDataUrl);
  pushTrace('recognize-call');
  const { data } = await withTimeout(
    worker.recognize(prepared),
    120000,
    '识别超时（120 秒）。图片可能过大，或本机性能不足；你可以直接手动录入题目。',
  );
  pushTrace('recognize-done', 1);
  // tidy() 也会作用于原始文本，便于“查看原始识别文本”时不带满屏空格
  const { fields, flags } = structureText(data.text || '');
  return {
    text: tidy(data.text || ''),
    confidence: Math.round((data.confidence || 0) * 10) / 10,
    fields,
    elapsedMs: Date.now() - started,
    flags,
  };
}

/** 仅供测试与调试：释放 worker */
export async function terminateLocalOcr(): Promise<void> {
  if (!workerPromise) return;
  try {
    const w = (await workerPromise) as { terminate: () => Promise<void> };
    await w.terminate();
  } catch {
    /* ignore */
  }
  workerPromise = null;
  loading = false;
}