/**
 * 教师 PDF 的文字抽取（零付费方案）。
 *
 * 优先直接读取 PDF 里已有的文字层，不做 OCR、不调用任何模型；
 * 只有扫描件（没有文字层）时，才提示老师手动录入或用学生端的拍照流程。
 */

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
      const m = line.match(OPTION_RE);
      if (m && m[2] && m[2].length >= 1) options.push({ key: m[1], text: m[2].trim() });
      else stemLines.push(line);
    }
    out.push({ no: kept[i].no, text: stemLines.join('\n').trim(), options });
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