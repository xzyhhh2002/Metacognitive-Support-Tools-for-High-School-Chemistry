import { useRef, useState } from 'react';
import { PRESET_PAPER, findPresetByContent } from '../data/paper';
import { getQuestion } from '../data';
import type { PaperQuestion } from '../data/paper';
import { startReviewWithSubject } from '../lib/reviewStore';
import { REVIEW_CASE_ID } from '../data/review';
import { clearImportedPaper, loadImportedPaper, parsePaperFile, saveImportedPaper } from '../lib/paperFile';
import type { PaperFile } from '../lib/paperFile';
import { analyzeSubject } from '../ai/subject';
import { topicHasPractice } from '../data/practice';
import { SectionHeading, cn } from '../components/ui';
import { IconArrow, IconDoc } from '../components/icons';

type Source = { kind: 'preset' } | { kind: 'imported'; paper: PaperFile };

/** 目录行：桌面三栏（题号+符号 / 题干 / 操作），手机两行 */
function IndexRow({
  no,
  stem,
  linked,
  actionRole,
  stemRole,
  noRole,
  onOpen,
}: {
  no: number;
  stem: string;
  linked: boolean;
  actionRole: string;
  stemRole: string;
  noRole: string;
  onOpen: () => void;
}) {
  return (
    <div
      className={cn(
        'grid items-start gap-x-6 gap-y-3 border-b border-line py-5',
        'grid-cols-[5.5rem_1fr] sm:grid-cols-[6rem_1fr_auto]',
      )}
    >
      <div className="flex items-baseline gap-2 sm:pt-1">
        <span className="num text-[22px] leading-none text-ink-900" data-role={noRole}>
          {no}
        </span>
        <span
          role="img"
          aria-label={linked ? '有配套练习' : '暂无配套练习'}
          title={linked ? '有配套练习' : '暂无配套练习'}
          className={cn('text-[12px] leading-none', linked ? 'text-brand-600' : 'text-ink-400')}
        >
          {linked ? '◆' : '◇'}
        </span>
      </div>

      <p className="book-sm col-span-2 sm:col-span-1" data-role={stemRole}>
        {stem}
      </p>

      <div className="col-start-2 sm:col-start-3 sm:pt-0.5">
        <button
          type="button"
          data-role={actionRole}
          onClick={onOpen}
          className="group inline-flex items-baseline gap-2 text-[13px] text-ink-900 hover:text-brand-700"
        >
          复盘这题
          <IconArrow className="h-3.5 w-3.5 translate-y-0.5 text-ink-400 group-hover:text-brand-700" />
        </button>
      </div>
    </div>
  );
}

export function ReviewPaperPage({ navigate }: { navigate: (path: string) => void }) {
  const [imported, setImported] = useState<PaperFile | null>(() => loadImportedPaper());
  const [source, setSource] = useState<Source>(imported ? { kind: 'imported', paper: imported } : { kind: 'preset' });
  const [error, setError] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const text = await file.text();
      const parsed = parsePaperFile(text);
      if (!parsed.ok || !parsed.paper) {
        setError(parsed.error || '导入失败。');
        return;
      }
      saveImportedPaper(parsed.paper);
      setImported(parsed.paper);
      setSource({ kind: 'imported', paper: parsed.paper });
    } catch (err) {
      setError(`读取文件失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const startPreset = (q: PaperQuestion) => {
    startReviewWithSubject(REVIEW_CASE_ID, {
      source: 'paper',
      sourceId: q.linkedQuestionId,
      paperNo: q.no,
      stem: q.stem,
      options: q.options,
      conditions: q.conditions,
      hasPractice: !!q.practices && Object.keys(q.practices).length > 0,
      practices: q.practices as Record<string, string> | undefined,
    });
    navigate('#/review');
  };

  const startImported = (paper: PaperFile, no: number) => {
    const q = paper.questions.find((item) => item.no === no);
    if (!q) return;
    // 用内容指纹恢复预置卷里已核验的变式映射；题干/选项改动后匹配不到就不派题
    const matched = findPresetByContent(q.stem, q.options);
    startReviewWithSubject(REVIEW_CASE_ID, {
      source: 'paper',
      paperNo: q.no,
      stem: q.stem,
      options: q.options,
      conditions: q.conditions.length ? q.conditions : [],
      hasPractice: !!matched?.practices && Object.keys(matched.practices).length > 0,
      practices: matched?.practices as Record<string, string> | undefined,
    });
    navigate('#/review');
  };

  const current = source.kind === 'imported' ? source.paper : null;
  const presetLinked = PRESET_PAPER.questions.filter((q) => !!q.practices && Object.keys(q.practices).length > 0).length;

  return (
    <div className="mx-auto w-full max-w-4xl px-5 pb-20 sm:px-8">
      <div className="pt-10 sm:pt-12">
        <SectionHeading
          eyebrow="复盘一道错题"
          title="从老师的试卷里选题"
          right={
            <button
              type="button"
              onClick={() => navigate('#/review/start')}
              className="text-[12.5px] text-ink-500 underline underline-offset-4 hover:text-brand-700"
            >
              返回
            </button>
          }
        />
      </div>

      {/* 卷头：只在这里说明一次「已校对」，导入入口收在右侧 */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-y border-line py-4">
        <div className="min-w-0">
          <div className="font-serif text-[17px] text-ink-900">
            {current ? current.title : PRESET_PAPER.title}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[12px] text-ink-500">
            <span>已校对</span>
            <span className="num">{current ? current.questions.length : PRESET_PAPER.questions.length} 题</span>
            {!current && (
              <span className="num">
                有配套练习 {presetLinked}/{PRESET_PAPER.questions.length}
              </span>
            )}
            <span>{current ? '老师导入' : '预置试卷'}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
          {imported && !current && (
            <button
              type="button"
              data-role="use-imported"
              onClick={() => setSource({ kind: 'imported', paper: imported })}
              className="text-brand-700 underline underline-offset-4 hover:text-brand-800"
            >
              用我导入的试卷
            </button>
          )}
          {current && (
            <button
              type="button"
              onClick={() => setSource({ kind: 'preset' })}
              className="text-brand-700 underline underline-offset-4 hover:text-brand-800"
            >
              改用预置试卷
            </button>
          )}
          <button
            type="button"
            data-role="import-paper"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 text-ink-600 hover:text-brand-700"
          >
            <IconDoc className="h-3.5 w-3.5" />
            导入老师的试卷
          </button>
          {imported && (
            <button
              type="button"
              data-role="clear-imported"
              onClick={() => {
                clearImportedPaper();
                setImported(null);
                setSource({ kind: 'preset' });
              }}
              className="text-ink-500 hover:text-brand-700"
            >
              移除
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        data-role="paper-file-input"
        onChange={(e) => void onImport(e.target.files?.[0])}
      />

      {error && (
        <p className="mt-3 border-l-2 border-brand-600 bg-brand-50 px-3 py-2 text-[12.5px] text-brand-900" data-role="import-error">
          导入失败：{error}
        </p>
      )}

      {/* 图例：整页只出现一次，放在第一题之前 */}
      <div
        className="flex flex-wrap items-center gap-x-6 gap-y-1 py-4 text-[12px] text-ink-600"
        data-role="paper-legend"
      >
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="text-brand-600">◆</span>
          有配套练习
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="text-ink-400">◇</span>
          暂无配套练习
        </span>
        <span className="text-ink-500">两种都可以点「复盘这题」</span>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="ml-auto text-[11.5px] text-ink-500 underline underline-offset-4 hover:text-brand-700 sm:hidden"
        >
          {menuOpen ? '收起说明' : '说明'}
        </button>
      </div>

      {menuOpen && (
        <p className="mb-4 border-l-2 border-line px-3 text-[12px] leading-relaxed text-ink-600 sm:hidden">
          按课上讲的题号找到那道题；符号表示这道题有没有已核对的变式练习。
        </p>
      )}

      <div className="border-t border-line">
        {current
          ? current.questions.map((q) => {
              const matched = findPresetByContent(q.stem, q.options);
              return (
                <IndexRow
                  key={q.no}
                  no={q.no}
                  stem={q.stem}
                  linked={!!matched?.practices && Object.keys(matched.practices).length > 0}
                  actionRole={`imported-pick-${q.no}`}
                  stemRole={`imported-stem-${q.no}`}
                  noRole={`imported-no-${q.no}`}
                  onOpen={() => startImported(current, q.no)}
                />
              );
            })
          : PRESET_PAPER.questions.map((q) => (
              <IndexRow
                key={q.no}
                no={q.no}
                stem={q.stem}
                linked={!!q.practices && Object.keys(q.practices).length > 0}
                actionRole={`paper-pick-${q.no}`}
                stemRole={`paper-stem-${q.no}`}
                noRole={`paper-no-${q.no}`}
                onOpen={() => startPreset(q)}
              />
            ))}
      </div>

      <p className="mt-6 text-[11.5px] leading-relaxed text-ink-500">
        老师也可以上传自己的 PDF、校正题号与边界后导出，你再从这里导入——全程不经服务器。
      </p>
    </div>
  );
}