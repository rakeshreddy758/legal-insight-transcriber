import { useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, GitCompareArrows, ShieldAlert } from 'lucide-react';
import type { CaseDetailPayload, ContradictionDistinction, ReviewStatus } from '../types';
import { api } from '../api';
import { ConfidenceLabel } from '../components/ConfidenceLabel';
import { EASE_PREMIUM } from '../components/MotionPrimitives';

interface ContradictionsViewProps {
  detail: CaseDetailPayload | null;
  loading: boolean;
  onRefreshCase: () => void;
}

const DISTINCTIONS: ('All' | ContradictionDistinction)[] = [
  'All',
  'Potential Contradiction',
  'Difference in Perspective',
  'Missing Context',
  'Unresolved Factual Question',
];

const REVIEW_STATUSES: ReviewStatus[] = ['Unreviewed', 'Verified', 'Flagged', 'Rejected'];

const DISTINCTION_STYLE: Record<ContradictionDistinction, string> = {
  'Potential Contradiction': 'text-rose-300 bg-rose-500/12 border-rose-400/30',
  'Difference in Perspective': 'text-[#60A5FA] bg-[#477BFF]/14 border-[#477BFF]/35',
  'Missing Context': 'text-amber-300 bg-amber-500/12 border-amber-400/30',
  'Unresolved Factual Question': 'text-violet-300 bg-violet-500/14 border-violet-400/35',
};

export function ContradictionsView({ detail, loading, onRefreshCase }: ContradictionsViewProps) {
  const [filter, setFilter] = useState<'All' | ContradictionDistinction>('All');
  const [errorMsg, setErrorMsg] = useState('');

  if (loading && !detail) {
    return (
      <div className="space-y-5">
        <div className="h-12 w-64 rounded-xl skeleton-shimmer" />
        <div className="h-64 rounded-2xl skeleton-shimmer" />
      </div>
    );
  }
  if (!detail) {
    return (
      <div className="gradient-border-card rounded-2xl p-12 text-center text-sm text-[#A6B1C5]">
        Select a case to compare potentially conflicting statements.
      </div>
    );
  }

  const { case: caseRec, contradictions } = detail;
  const visible =
    filter === 'All'
      ? contradictions
      : contradictions.filter((c) => c.distinctionType === filter);

  const handleStatusChange = async (id: string, status: ReviewStatus) => {
    setErrorMsg('');
    try {
      await api.updateContradictionReview(id, status);
      onRefreshCase();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update review status.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Contradiction Detection</h1>
          <p className="text-sm text-[#A6B1C5] mt-1">
            {caseRec.title} · <span className="font-mono text-[#20D5E8]">{caseRec.caseNumber}</span>
            {caseRec.isDemo ? ' · Synthetic demo data' : ''}
          </p>
        </div>
        <span className="text-xs font-mono text-[#A6B1C5] tabular-nums">
          Showing {visible.length} of {contradictions.length} comparisons
        </span>
      </div>

      <div className="ai-accent-panel rounded-xl px-4 py-3 text-xs text-[#D5DFF2] leading-relaxed flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Flagged comparisons distinguish between a possible factual contradiction, a difference in perspective, missing documentary context, or an unresolved question. None of these items establish falsehood or legal liability.
        </span>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 text-xs text-rose-200 bg-rose-500/12 border border-rose-400/30 rounded-lg px-4 py-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#0C1426] border border-white/10 rounded-xl">
        {DISTINCTIONS.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setFilter(d)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
              filter === d
                ? 'bg-[#477BFF]/20 text-white border border-[#477BFF]/45 shadow-sm'
                : 'text-[#A6B1C5] hover:text-white border border-transparent hover:bg-white/[0.04]'
            }`}
          >
            {d}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="gradient-border-card rounded-2xl p-12 text-center space-y-2">
          <GitCompareArrows className="w-8 h-8 text-[#60A5FA]/60 mx-auto" aria-hidden="true" />
          <p className="text-sm text-[#A6B1C5]">
            {contradictions.length === 0
              ? 'No potential contradictions flagged in this transcript.'
              : 'No entries match the selected classification filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {visible.map((item, idx) => (
            <motion.article
              key={item.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: Math.min(idx * 0.05, 0.2), ease: EASE_PREMIUM }}
              className="gradient-border-card rounded-2xl p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-2">
                  <span
                    className={`inline-block text-[11px] font-medium px-2.5 py-0.5 rounded-md border ${
                      DISTINCTION_STYLE[item.distinctionType]
                    }`}
                  >
                    {item.distinctionType}
                  </span>
                  <h2 className="text-lg font-semibold text-white">{item.title}</h2>
                </div>
                <select
                  aria-label={`Review status for ${item.title}`}
                  value={item.reviewStatus}
                  onChange={(e) => handleStatusChange(item.id, e.target.value as ReviewStatus)}
                  className="text-xs px-2.5 py-1.5 border border-white/15 rounded-lg bg-[#080D1B] text-[#E2E8F0] shrink-0 self-start cursor-pointer"
                >
                  {REVIEW_STATUSES.map((st) => (
                    <option key={st} value={st} className="bg-[#0C1426] text-white">
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {/* Side-by-side statement comparison (flat tinted containers) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#080D1B]/75 border border-white/8 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-white flex flex-wrap items-center justify-between gap-2">
                    <span>Statement 1 · {item.firstSpeaker}</span>
                    <span className="font-mono text-[#20D5E8] tabular-nums">{item.firstTimestamp}</span>
                  </p>
                  <p className="text-sm text-[#C7D2E5] leading-relaxed">&ldquo;{item.firstStatement}&rdquo;</p>
                </div>

                <div className="bg-[#080D1B]/75 border border-white/8 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-white flex flex-wrap items-center justify-between gap-2">
                    <span>Statement 2 · {item.secondSpeaker}</span>
                    <span className="font-mono text-[#20D5E8] tabular-nums">{item.secondTimestamp}</span>
                  </p>
                  <p className="text-sm text-[#C7D2E5] leading-relaxed">&ldquo;{item.secondStatement}&rdquo;</p>
                </div>
              </div>

              <div className="pt-3 border-t border-white/8 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-[#A6B1C5] mb-1">Explanation of possible inconsistency</p>
                  <p className="text-sm text-[#D6DEEE] leading-relaxed">{item.explanation}</p>
                </div>
                <ConfidenceLabel level={item.confidence} reason={item.confidenceReason} showReason />
              </div>
            </motion.article>
          ))}
        </div>
      )}
    </div>
  );
}
