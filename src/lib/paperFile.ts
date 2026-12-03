import { nowIso } from './id';

/**
 * 试卷文件：教师端导出、学生端导入，纯本地，不经过任何服务器。
 *
 * 设计目标只有一个：把「老师校对过的这份卷子」原样交给另一台设备，
 * 学生按题号就能选到同一道题。所以文件里只放题号、题干、选项、条件，
 * 不放答案（学生端用不到，也不该带过去）。
 */

export const PAPER_FILE_FORMAT = 'chem-meta-paper';
export const PAPER_FILE_VERSION = 1;

export interface PaperFileQuestion {
  no: number;
  stem: string;
  options: { key: string; text: string }[];
  conditions: string[];
}

export interface PaperFile {
  format: typeof PAPER_FILE_FORMAT;
  version: number;
  title: string;
  exportedAt: string;
  /** 老师是否已完成校对（导出前必须为 true） */
  verified: boolean;
  questions: PaperFileQuestion[];
}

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
  '稀释',
];

/** 从题干里粗提条件，教师之后仍可手动改 */
export function guessConditions(stem: string): string[] {
  return CONDITIONS.filter((c) => stem.includes(c));
}

export function buildPaperFile(title: string, questions: PaperFileQuestion[]): PaperFile {
  return {
    format: PAPER_FILE_FORMAT,
    version: PAPER_FILE_VERSION,
    title: title.trim() || '未命名试卷',
    exportedAt: nowIso(),
    verified: true,
    questions: questions
      .filter((q) => q.stem.trim().length > 0)
      .map((q) => ({
        no: q.no,
        stem: q.stem.trim(),
        options: q.options.filter((o) => o.text.trim()),
        conditions: q.conditions.length ? q.conditions : guessConditions(q.stem),
      }))
      .sort((a, b) => a.no - b.no),
  };
}

export interface ParseResult {
  ok: boolean;
  paper?: PaperFile;
  error?: string;
}

export function parsePaperFile(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: '这不是有效的 JSON 文件。' };
  }
  const obj = raw as Partial<PaperFile>;
  if (!obj || typeof obj !== 'object') return { ok: false, error: '文件内容为空。' };
  if (obj.format !== PAPER_FILE_FORMAT) {
    return { ok: false, error: '这不是本系统导出的试卷文件（格式标识不匹配）。' };
  }
  if (!Array.isArray(obj.questions) || obj.questions.length === 0) {
    return { ok: false, error: '文件里没有题目。' };
  }
  const questions: PaperFileQuestion[] = [];
  for (const q of obj.questions as PaperFileQuestion[]) {
    if (!q || typeof q.stem !== 'string' || !q.stem.trim()) continue;
    questions.push({
      no: Number(q.no) || questions.length + 1,
      stem: q.stem.trim(),
      options: Array.isArray(q.options)
        ? q.options.filter((o) => o && typeof o.text === 'string').map((o, i) => ({
            key: String(o.key || 'ABCD'[i] || 'A'),
            text: o.text,
          }))
        : [],
      conditions: Array.isArray(q.conditions) ? q.conditions.filter((c) => typeof c === 'string') : [],
    });
  }
  if (!questions.length) return { ok: false, error: '文件里没有可用的题目。' };
  return {
    ok: true,
    paper: {
      format: PAPER_FILE_FORMAT,
      version: Number(obj.version) || PAPER_FILE_VERSION,
      title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : '老师的试卷',
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : nowIso(),
      verified: obj.verified !== false,
      questions: questions.sort((a, b) => a.no - b.no),
    },
  };
}

/** 触发下载（浏览器本地，不经过服务器） */
export function downloadPaper(paper: PaperFile): void {
  const blob = new Blob([JSON.stringify(paper, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safe = paper.title.replace(/[\\/:*?"<>|]/g, '-').slice(0, 40);
  a.href = url;
  a.download = `${safe}-${paper.questions.length}题.chempaper.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ------------------------------------------------------------------ */
/* 学生端保存导入的试卷                                                */
/* ------------------------------------------------------------------ */

const PAPER_KEY = 'chem-meta.paper.v1';
export const PAPER_STORAGE_KEY = PAPER_KEY;

export function loadImportedPaper(): PaperFile | null {
  try {
    const raw = localStorage.getItem(PAPER_KEY);
    if (!raw) return null;
    const parsed = parsePaperFile(raw);
    return parsed.ok ? parsed.paper ?? null : null;
  } catch {
    return null;
  }
}

export function saveImportedPaper(paper: PaperFile): void {
  localStorage.setItem(PAPER_KEY, JSON.stringify(paper));
}

export function clearImportedPaper(): void {
  localStorage.removeItem(PAPER_KEY);
}