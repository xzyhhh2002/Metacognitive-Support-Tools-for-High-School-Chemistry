import { useEffect, useRef, useState } from 'react';
import type { ReviewSubject } from '../types';
import { fileToDataUrl } from '../ai/ocr';
import type { OcrFields } from '../ai/ocr';
import { recognizeLocal, warmupLocalOcr } from '../lib/ocrLocal';
import { startReviewWithSubject } from '../lib/reviewStore';
import { REVIEW_CASE_ID } from '../data/review';
import { Badge, Button, Callout, Card, Field, SectionHeading, TextArea, cn } from '../components/ui';
import { IconAlert, IconArrow, IconBulb, IconCamera, IconCheck, IconRefresh } from '../components/icons';

type Phase = 'pick' | 'recognizing' | 'correct' | 'manual';

const EMPTY: OcrFields = {
  stem: '',
  options: [],
  conditions: [],
  equations: [],
  kcHints: [],
  uncertain: [],
  notes: '',
};

/** 题库可能覆盖的关键词：用于提示“这道题有没有匹配练习” */
const BANK_HINTS = /氩气|惰性|恒容|恒压|压缩|平衡|浓度|压强/;

export function ReviewUploadPage({ navigate }: { navigate: (path: string) => void }) {
  const [phase, setPhase] = useState<Phase>('pick');
  const [image, setImage] = useState('');
  const [fields, setFields] = useState<OcrFields>(EMPTY);
  const [recognized, setRecognized] = useState<OcrFields | null>(null);
  const [rawText, setRawText] = useState('');
  const [confidence, setConfidence] = useState<number | null>(null);
  const [flags, setFlags] = useState<string[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  /** 第一次在本机使用识别资源；之后浏览器已缓存，不再提示“正在准备” */
  const [firstRun, setFirstRun] = useState(() => {
    try {
      return !localStorage.getItem('chem-meta.ocr.ready.v1');
    } catch {
      return true;
    }
  });
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    warmupLocalOcr();
  }, []);

  const runLocal = async (dataUrl: string) => {
    setPhase('recognizing');
    setError('');
    try {
      const result = await recognizeLocal(dataUrl);
      setFields(result.fields);
      setRecognized(result.fields);
      setRawText(result.text);
      setConfidence(result.confidence);
      setFlags(result.flags);
      setElapsed(result.elapsedMs);
      setPhase('correct');
      try {
        localStorage.setItem('chem-meta.ocr.ready.v1', '1');
      } catch {
        /* 忽略 */
      }
      setFirstRun(false);
    } catch (err) {
      setError(
        `本地识别没有成功（${err instanceof Error ? err.message : String(err)}）。原图已保留，你可以对着它手动补录。`,
      );
      setPhase('manual');
    }
  };

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const dataUrl = await fileToDataUrl(file);
      setImage(dataUrl);
      await runLocal(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : '图片读取失败');
      setPhase('pick');
    }
  };

  const bankLike = BANK_HINTS.test(fields.stem + fields.conditions.join(' '));
  const canConfirm = fields.stem.trim().length >= 6;

  const confirm = () => {
    const correctedFields: string[] = [];
    if (recognized) {
      if (recognized.stem !== fields.stem) correctedFields.push('题干');
      if (JSON.stringify(recognized.options) !== JSON.stringify(fields.options)) correctedFields.push('选项');
      if (recognized.conditions.join('|') !== fields.conditions.join('|')) correctedFields.push('条件');
    }
    const subject: ReviewSubject = {
      source: 'photo',
      stem: fields.stem.trim(),
      options: fields.options.filter((o) => o.text.trim()),
      conditions: fields.conditions.filter((c) => c.trim()),
      imageDataUrl: image || undefined,
      ocr: recognized
        ? {
            model: '浏览器本地 OCR（Tesseract chi_sim+eng）',
            elapsedMs: elapsed,
            uncertain: [...(recognized.uncertain ?? []), ...flags],
            notes: recognized.notes,
            corrected: correctedFields.length > 0,
            correctedFields,
          }
        : undefined,
      hasPractice: bankLike,
    };
    startReviewWithSubject(REVIEW_CASE_ID, subject);
    navigate('#/review');
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-20 sm:px-6">
      <div className="pt-8">
        <SectionHeading
          eyebrow="复盘一道错题"
          title="先把题目拍下来"
          right={
            <Button variant="ghost" size="sm" onClick={() => navigate('#/review/start')}>
              返回
            </Button>
          }
        />
      </div>

      {(phase === 'pick' || phase === 'recognizing') && (
        <Card className="p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              data-role="take-photo"
              onClick={() => cameraRef.current?.click()}
              className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-brand-200 bg-brand-50/40 px-4 py-8 transition-colors hover:border-brand-400 hover:bg-brand-50"
            >
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-brand-600">
                <IconCamera className="h-5 w-5" />
              </span>
              <span className="text-sm font-medium text-ink-800">拍照上传</span>
              <span className="text-[11px] text-ink-500">拍试卷上的这道题</span>
            </button>
            <button
              type="button"
              data-role="choose-file"
              onClick={() => fileRef.current?.click()}
              className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-line bg-white px-4 py-8 transition-colors hover:border-brand-300"
            >
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-mist text-ink-600">
                <IconCamera className="h-5 w-5" />
              </span>
              <span className="text-sm font-medium text-ink-800">从相册或电脑选择</span>
              <span className="text-[11px] text-ink-500">JPG / PNG / WEBP</span>
            </button>
          </div>

          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            data-role="camera-input"
            onChange={(e) => void pickFile(e.target.files?.[0])}
          />
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            data-role="file-input"
            onChange={(e) => void pickFile(e.target.files?.[0])}
          />

          {phase === 'recognizing' && (
            <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50/60 px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
                <span className="text-sm text-brand-800">
                  {firstRun ? '首次使用，正在准备识别资源……' : '正在识别这道题……'}
                </span>
              </div>
              <button
                type="button"
                data-role="skip-to-prepared"
                onClick={() => navigate('#/review/bank/eq-c7')}
                className="mt-2 text-[11.5px] font-medium text-brand-700 underline-offset-2 hover:underline"
              >
                识别较慢？先用已校对的题目继续 →
              </button>
            </div>
          )}
        </Card>
      )}

      {(phase === 'correct' || phase === 'manual') && (
        <div className="space-y-4">
          {error && (
            <Callout tone="warn" title="识别没有完成" icon={<IconAlert className="h-4 w-4" />}>
              {error}
            </Callout>
          )}

          {image && (
            <Card className="p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium text-ink-700">原图（保留，随时可对照）</span>
                <Button
                  variant="ghost"
                  size="sm"
                  data-role="reupload"
                  onClick={() => {
                    setPhase('pick');
                    setImage('');
                    setFields(EMPTY);
                    setRecognized(null);
                  }}
                >
                  换一张
                </Button>
              </div>
              <img
                src={image}
                alt="上传的错题原图"
                data-role="original-image"
                className="max-h-72 w-full rounded-xl border border-line object-contain"
              />
            </Card>
          )}

          <Card className="p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-ink-800">核对识别结果</h3>
              <div className="flex flex-wrap items-center gap-2">
                {confidence !== null && (
                  <Badge tone={confidence >= 70 ? 'good' : confidence >= 45 ? 'warn' : 'bad'}>
                    识别置信度 {confidence}%
                  </Badge>
                )}
                <Badge tone={phase === 'correct' ? 'info' : 'warn'}>
                  {phase === 'correct' ? `本地识别 · ${(elapsed / 1000).toFixed(1)}s` : '手动录入'}
                </Badge>
              </div>
            </div>

            <p className="mb-3 rounded-xl bg-mist px-3 py-2 text-[12px] leading-relaxed text-ink-600" data-role="correction-hint">
              请重点核对三处：<b>化学式</b>（下标、平衡箭头）、<b>数值</b>、<b>单位</b>。改完再点「确认题目」。
            </p>

            {flags.length > 0 && (
              <Callout tone="warn" title="这些地方请重点核对" className="mb-3">
                <ul className="list-disc space-y-0.5 pl-4 text-[12px]">
                  {flags.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </Callout>
            )}

            <Field label="题干" hint="化学式请写成 N₂、H₂、NH₃ 这样的下标形式；平衡箭头用 ⇌。">
              <TextArea
                data-role="ocr-stem"
                rows={4}
                value={fields.stem}
                onChange={(e) => setFields((p) => ({ ...p, stem: e.target.value }))}
                placeholder="把题目原文补录进来"
              />
            </Field>

            <div className="mt-4">
              <div className="label mb-2">选项</div>
              <div className="space-y-2">
                {fields.options.map((o, i) => (
                  <div key={`${o.key}-${i}`} className="flex items-start gap-2">
                    <input
                      value={o.key}
                      data-role={`ocr-option-key-${i}`}
                      onChange={(e) =>
                        setFields((p) => {
                          const next = p.options.slice();
                          next[i] = { ...next[i], key: e.target.value };
                          return { ...p, options: next };
                        })
                      }
                      className="h-10 w-12 shrink-0 rounded-xl border border-line bg-white text-center text-sm"
                    />
                    <input
                      value={o.text}
                      data-role={`ocr-option-text-${i}`}
                      onChange={(e) =>
                        setFields((p) => {
                          const next = p.options.slice();
                          next[i] = { ...next[i], text: e.target.value };
                          return { ...p, options: next };
                        })
                      }
                      className="h-10 w-full rounded-xl border border-line bg-white px-3 text-sm"
                      placeholder="选项内容"
                    />
                  </div>
                ))}
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="mt-2"
                data-role="add-option"
                onClick={() =>
                  setFields((p) => ({
                    ...p,
                    options: [...p.options, { key: 'ABCD'[p.options.length] || 'E', text: '' }],
                  }))
                }
              >
                + 添加一个选项
              </Button>
            </div>

            <div className="mt-4">
              <Field label="题干里的关键条件" hint="例如：恒温、恒容密闭容器、充入少量氩气。练习会按条件挑。">
                <div className="flex flex-wrap gap-2">
                  {fields.conditions.map((c, i) => (
                    <span
                      key={`${c}-${i}`}
                      className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs text-brand-800"
                    >
                      {c}
                      <button
                        type="button"
                        onClick={() => setFields((p) => ({ ...p, conditions: p.conditions.filter((_, j) => j !== i) }))}
                        className="text-brand-600 hover:text-brand-800"
                        aria-label={`删除条件 ${c}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  <input
                    data-role="condition-input"
                    placeholder="输入条件后按回车"
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter') return;
                      const value = (e.target as HTMLInputElement).value.trim();
                      if (!value) return;
                      setFields((p) => ({ ...p, conditions: [...p.conditions, value] }));
                      (e.target as HTMLInputElement).value = '';
                    }}
                    className="h-8 min-w-[10rem] flex-1 rounded-full border border-line bg-white px-3 text-xs"
                  />
                </div>
              </Field>
            </div>

            {rawText && (
              <details className="mt-4 rounded-xl border border-line bg-mist/60 p-3">
                <summary className="cursor-pointer text-xs font-medium text-ink-600">
                  查看原始识别文本（校对时可对照）
                </summary>
                <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-[11px] leading-relaxed text-ink-600">
                  {rawText}
                </pre>
              </details>
            )}

            {!bankLike && fields.stem.trim().length > 0 && (
              <Callout tone="warn" title="这道题暂时没有匹配的练习" className="mt-4">
                题库里还没有与这道题对应的变式。你仍然可以完成：记录当时的想法 → 核对知识点与步骤 → 追问归因 → 写下改进策略；
                <b>只有“自动推荐练习”会显示为暂无匹配</b>。
              </Callout>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
              <Button variant="ghost" size="sm" onClick={() => image && runLocal(image)} disabled={!image} data-role="retry-ocr">
                <IconRefresh className="h-4 w-4" />
                重新识别
              </Button>
              <Button variant="primary" data-role="confirm-question" disabled={!canConfirm} onClick={confirm}>
                确认题目，开始复盘
                <IconArrow className="h-4 w-4" />
              </Button>
            </div>
          </Card>

          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-ink-500">
            <IconCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
            最终以你核对后的文本为准；图片、题目与识别结果都只保存在这台设备的浏览器里。
          </p>
        </div>
      )}
    </div>
  );
}