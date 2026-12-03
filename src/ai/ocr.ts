import type { LiveProviderStatus } from '../types';

/**
 * 错题识别客户端。
 *
 * 图片只发给本机/自建服务端的 /api/ocr，由服务端用视觉模型识别；
 * 密钥不进入浏览器。服务端未配置或识别失败时，调用方应降级为手动录入。
 */

export interface OcrFields {
  stem: string;
  options: { key: string; text: string }[];
  conditions: string[];
  equations: string[];
  kcHints: string[];
  uncertain: string[];
  notes: string;
}

export interface OcrResult {
  ok: true;
  model: string;
  elapsedMs: number;
  fields: OcrFields;
}

export class OcrError extends Error {
  code: string;
  /** 是否属于“服务端没配识别能力”，用于提示降级而不是报错 */
  unavailable: boolean;

  constructor(message: string, code = 'ocr_failed') {
    super(message);
    this.name = 'OcrError';
    this.code = code;
    this.unavailable = [
      'ocr_not_configured',
      'ocr_upstream_failed',
      'ocr_unparsable',
      'ocr_timeout',
      'ocr_failed',
      'network_error',
    ].includes(code);
  }
}

const ENDPOINT = '/api/ocr';

/** 服务端是否具备识别能力；静态托管没有 /api，一律视为不可用 */
export async function fetchOcrAvailability(): Promise<{ available: boolean; model: string; message: string }> {
  try {
    const res = await fetch('/api/provider', { headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(String(res.status));
    const data = (await res.json()) as LiveProviderStatus;
    const vision = data.vision;
    return {
      available: !!vision?.configured,
      model: vision?.model ?? '',
      message: vision?.message ?? '服务端未返回识别能力信息。',
    };
  } catch {
    return {
      available: false,
      model: '',
      message: '当前页面没有连接识别服务（静态部署）。可以看着原图手动录入，继续复盘。',
    };
  }
}

/** 把文件读成 data URL，并做一次尺寸压缩，避免手机照片过大 */
export async function fileToDataUrl(file: File, maxEdge = 1600): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });

  if (!/^data:image\//.test(raw)) throw new Error('这不是图片文件');

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('图片解码失败'));
      el.src = raw;
    });
    const scale = Math.min(1, maxEdge / Math.max(img.width, img.height));
    if (scale >= 1 && raw.length < 3.5 * 1024 * 1024) return raw;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return raw;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.86);
  } catch {
    return raw;
  }
}

export async function recognizeQuestion(imageDataUrl: string): Promise<OcrResult> {
  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ image: imageDataUrl }),
    });
  } catch {
    throw new OcrError('无法连接识别服务。你可以看着原图手动录入题目。', 'network_error');
  }

  let data: { code?: string; message?: string } & Partial<OcrResult> = {};
  try {
    data = (await res.json()) as typeof data;
  } catch {
    data = {};
  }

  if (!res.ok || !data.fields) {
    throw new OcrError(
      data.message || `识别服务返回 HTTP ${res.status}。你可以看着原图手动录入题目。`,
      data.code || 'ocr_failed',
    );
  }

  const f = data.fields;
  return {
    ok: true,
    model: data.model || '',
    elapsedMs: data.elapsedMs || 0,
    fields: {
      stem: f.stem || '',
      options: Array.isArray(f.options) ? f.options : [],
      conditions: Array.isArray(f.conditions) ? f.conditions : [],
      equations: Array.isArray(f.equations) ? f.equations : [],
      kcHints: Array.isArray(f.kcHints) ? f.kcHints : [],
      uncertain: Array.isArray(f.uncertain) ? f.uncertain : [],
      notes: f.notes || '',
    },
  };
}