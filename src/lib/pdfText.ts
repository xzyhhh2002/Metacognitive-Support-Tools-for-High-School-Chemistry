/**
 * 教师 PDF 的文字抽取（零付费方案）。
 *
 * 优先直接读取 PDF 里已有的文字层，不做 OCR、不调用任何模型；
 * 只有扫描件（没有文字层）时，才提示老师手动录入或用学生端的拍照流程。
 */

import { prettifyFormulas } from './formula';

export interface ExtractedQuestion {
  no: number;
  text: string;
  options: { key: string; text: string }[];
}

export interface PdfExtractResult {
  pageCount: number;
  charCount: number;
  /** 是否像扫描件（几乎没有文字层） */
  scanned: boolean;
  questions: ExtractedQuestion[];
  rawText: string;
}

const OPTION_RE = /^[（(]?\s*([A-D])\s*[)）.、．:：]\s*(.+)$/;
/** 同一行里挤了多个选项：A. … B. … C. … */
const INLINE_OPTION_RE = /(?:^|\s)([A-D])\s*[.、．:：]\s*/g;

/**
 * 拼接 PDF 里被硬换行切断的句子：
 * 上一行没有以句末标点结束时，直接接上，避免出现“充 入”这种断字。
 */
export function joinWrappedLines(lines: string[]): string {
  let out = '';
  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    if (!out) {
      out = t;
      continue;
    }
    if (/[。！？：；、]$/.test(out)) out += `\n${t}`;
    else out += t;
  }
  return out;
}
export function splitInlineOptions(line: string): { key: string; text: string }[] {
  const marks: { key: string; at: number; end: number }[] = [];
  INLINE_OPTION_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = INLINE_OPTION_RE.exec(line)) !== null) {
    marks.push({ key: m[1], at: m.index, end: m.index + m[0].length });
  }
  // 必须从 A 开始且顺序递增，避免把正文里的“A.”误判
  if (marks.length < 2) return [];
  const order = marks.map((x) => x.key).join('');
  if (!/^A/.test(order)) return [];
  const out: { key: string; text: string }[] = [];
  for (let i = 0; i < marks.length; i += 1) {
    const start = marks[i].end;
    const end = i + 1 < marks.length ? marks[i + 1].at : line.length;
    const body = line.slice(start, end).trim().replace(/^[，,、\s]+/, '');
    if (body) out.push({ key: marks[i].key, text: body });
  }
  return out.length >= 2 ? out : [];
}

/** 按题号切分：兼容“1.”“1、”“第1题”“（1）”等写法 */
export function splitQuestions(text: string): ExtractedQuestion[] {
  const normalized = text.replace(/\r/g, '').replace(/\u00a0/g, ' ');
  const lines = normalized.split('\n');
  const marks: { no: number; index: number }[] = [];
  const headRe = /^\s*(?:第\s*)?(\d{1,2})\s*(?:题)?\s*[.、．)）:：]\s*/;

  lines.forEach((line, i) => {
    const m = line.match(headRe);
    if (!m) return;
    const no = Number(m[1]);
    if (no >= 1 && no <= 60) marks.push({ no, index: i });
  });

  // 题号必须递增，过滤掉“2.5 mol”这类误判
  const kept: { no: number; index: number }[] = [];
  for (const mk of marks) {
    const last = kept[kept.length - 1];
    if (!last || mk.no === last.no + 1) kept.push(mk);
  }
  if (!kept.length) return [];

  const out: ExtractedQuestion[] = [];
  for (let i = 0; i < kept.length; i += 1) {
    const start = kept[i].index;
    const end = i + 1 < kept.length ? kept[i + 1].index : lines.length;
    const block = lines.slice(start, end).join('\n').replace(headRe, '');
    const blockLines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const options: { key: string; text: string }[] = [];
    const stemLines: string[] = [];
    for (const line of blockLines) {
      const inline = splitInlineOptions(line);
      if (inline.length >= 2) {
        options.push(...inline);
        continue;
      }
      const m = line.match(OPTION_RE);
      if (m && m[2] && m[2].length >= 1) options.push({ key: m[1], text: m[2].trim() });
      else stemLines.push(line);
    }
    out.push({
      no: kept[i].no,
      // PDF 文字层会把 N₂ 压成 N2，这里按白名单还原下标，老师仍需核对
      text: prettifyFormulas(joinWrappedLines(stemLines)),
      options: options.map((o) => ({ key: o.key, text: prettifyFormulas(o.text) })),
    });
  }
  return out;
}

export async function extractPdf(file: File): Promise<PdfExtractResult> {
  const pdfjs = await import('pdfjs-dist');
  const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = (workerMod as { default: string }).default;

  const buffer = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  const pages: string[] = [];
  for (let p = 1; p <= doc.numPages; p += 1) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const items = content.items as { str?: string; hasEOL?: boolean }[];
    let pageText = '';
    for (const item of items) {
      if (typeof item.str !== 'string') continue;
      pageText += item.str;
      if (item.hasEOL) pageText += '\n';
    }
    pages.push(pageText);
  }
  const rawText = pages.join('\n');
  const charCount = rawText.replace(/\s/g, '').length;
  return {
    pageCount: doc.numPages,
    charCount,
    scanned: charCount < 40 * doc.numPages,
    questions: splitQuestions(rawText),
    rawText,
  };
}