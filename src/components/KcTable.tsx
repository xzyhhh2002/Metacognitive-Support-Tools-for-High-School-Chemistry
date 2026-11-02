import type { KcStat } from '../types';
import { verdictLabel, verdictTone } from '../lib/scoring';
import { Badge, cn } from './ui';

export function KcTable({ stats, compact }: { stats: KcStat[]; compact?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-line text-left text-[11px] uppercase tracking-wider text-ink-500">
            <th className="py-2 pr-3 font-medium">知识点</th>
            <th className="py-2 pr-3 font-medium">作答证据</th>
            <th className="py-2 pr-3 font-medium">正确率</th>
            <th className="py-2 pr-3 font-medium">掌握判断</th>
            {!compact && <th className="py-2 pr-3 font-medium">你的自评</th>}
            {!compact && <th className="py-2 font-medium">差异</th>}
          </tr>
        </thead>
        <tbody>
          {stats.map((s) => {
            const pct = s.evidence ? Math.round(s.accuracy * 100) : 0;
            return (
              <tr key={s.kcId} className="border-b border-line/70 last:border-0">
                <td className="py-2.5 pr-3">
                  <div className="font-medium text-ink-800">{s.kcName}</div>
                </td>
                <td className="py-2.5 pr-3 text-xs text-ink-500">
                  {s.evidence === 0 ? '未作答' : `${s.correct}/${s.evidence} 题`}
                </td>
                <td className="py-2.5 pr-3">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-brand-50">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          pct >= 75 ? 'bg-emerald-400' : pct >= 50 ? 'bg-amber-400' : 'bg-rose-400',
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-xs tabular-nums text-ink-600">{s.evidence ? `${pct}%` : '—'}</span>
                  </div>
                </td>
                <td className="py-2.5 pr-3">
                  <Badge tone={verdictTone(s.verdict)}>{verdictLabel(s.verdict)}</Badge>
                </td>
                {!compact && (
                  <td className="py-2.5 pr-3 text-xs text-ink-500">
                    {s.selfClaim === 'mastered'
                      ? '已掌握'
                      : s.selfClaim === 'weak'
                        ? '薄弱'
                        : s.selfClaim === 'unsure'
                          ? '不确定'
                          : '未提及'}
                  </td>
                )}
                {!compact && (
                  <td className="py-2.5 text-xs">
                    {s.gap === 'over' ? (
                      <span className="text-rose-600">高估</span>
                    ) : s.gap === 'under' ? (
                      <span className="text-amber-600">低估</span>
                    ) : s.gap === 'aligned' ? (
                      <span className="text-emerald-600">一致</span>
                    ) : (
                      <span className="text-ink-500">—</span>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-3 text-[11px] leading-relaxed text-ink-500">
        判断规则：一个知识点至少需要 2 道题作为证据。只有 1 道题时，即使答错也标为“证据不足”，
        不会据此断言你没有掌握——单题表现可能来自审题、状态等偶然因素。
      </p>
    </div>
  );
}