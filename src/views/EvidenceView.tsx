import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, ChevronDown, FolderSearch, ShieldAlert } from 'lucide-react';
import type { CaseDetailPayload, EvidenceCategory, ReviewStatus } from '../types';
import { api } from '../api';
import { ConfidenceLabel } from '../components/ConfidenceLabel';
import { EASE_PREMIUM } from '../components/MotionPrimitives';

interface EvidenceViewProps {
  detail: CaseDetailPayload | null;
  loading: boolean;
  onRefreshCase: () => void;
}

const CATEGORIES: ('All' | EvidenceCategory)[] = [
  'All',
  'Document',
  'Agreement',
  'Contract',
  'Witness Statement',
  'Photograph',
  'Audio/Video Recording',
  'Physical Evidence',
  'Other',
];

const REVIEW_STATUSES: ReviewStatus[] = ['Unreviewed', 'Verified', 'Flagged', 'Rejected'];

export function EvidenceView({ detail, loading, onRefreshCase }: EvidenceViewProps) {
  const [filter, setFilter] = useState<'All' | EvidenceCategory>('All');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [errorMsg, setErrorMsg] = useState('');

  if (loading && !detail) {
    return (
      <div className="space-y-5">
        <div className="h-12 w-64 rounded-xl skeleton-shimmer" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="h-56 rounded-2xl skeleton-shimmer" />
          <div className="h-56 rounded-2xl skeleton-shimmer" />
        </div>
      </div>
    );
  }
  if (!detail) {
    return (
      <div className="gradient-border-card rounded-2xl p-12 text-center text-sm text-[#A6B1C5]">
        Select a case to examine referenced exhibits and documentary evidence.
      </div>
    );
  }

  const { case: caseRec, evidence } = detail;
  const visible = filter === 'All' ? evidence : evidence.filter((ev) => ev.category === filter);

  const handleStatusChange = async (id: string, status: ReviewStatus) => {
    setErrorMsg('');
    try {
      await api.updateEvidenceReview(id, status);
      onRefreshCase();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update evidence status.');
    }
  };

  const toggleQuote = (id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Evidence Analysis</h1>
          <p className="text-sm text-[#A6B1C5] mt-1">
            {caseRec.title} · <span className="font-mono text-[#20D5E8]">{caseRec.caseNumber}</span>
            {caseRec.isDemo ? ' · Synthetic demo data' : ''}
          </p>
        </div>
        <span className="text-xs font-mono text-[#A6B1C5] tabular-nums">
          Showing {visible.length} of {evidence.length} references
        </span>
      </div>

      <div className="ai-accent-panel rounded-xl px-4 py-3 text-xs text-[#D5DFF2] leading-relaxed flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-[#20D5E8] shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Items listed below are <strong className="text-white">references mentioned in the transcript</strong>. Listing an item does not verify its authenticity, chain of custody, admissibility, or legal weight.
        </span>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 text-xs text-rose-200 bg-rose-500/12 border border-rose-400/30 rounded-lg px-4 py-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#0C1426] border border-white/10 rounded-xl">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
              filter === cat
                ? 'bg-[#477BFF]/20 text-white border border-[#477BFF]/45 shadow-sm'
                : 'text-[#A6B1C5] hover:text-white border border-transparent hover:bg-white/[0.04]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="gradient-border-card rounded-2xl p-12 text-center space-y-2">
          <FolderSearch className="w-8 h-8 text-[#60A5FA]/60 mx-auto" aria-hidden="true" />
          <p className="text-sm text-[#A6B1C5]">
            {evidence.length === 0
              ? 'Not found in transcript. No evidence references were extracted for this case.'
              : 'No evidence references match the selected category.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {visible.map((ev, idx) => {
            const expanded = !collapsedIds.has(ev.id);
            return (
              <motion.article
                key={ev.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: Math.min(idx * 0.04, 0.2), ease: EASE_PREMIUM }}
                className="gradient-border-card rounded-2xl p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11.5px] font-medium text-[#8492AE]">
                        {ev.category} · Mentioned by <span className="text-[#C7D2E5]">{ev.mentionedBy}</span> ·{' '}
                        <span className="font-mono text-[#20D5E8] tabular-nums">{ev.timestamp}</span>
                      </p>
                      <h2 className="text-base font-semibold text-white mt-1">{ev.title}</h2>
                    </div>
                    <select
                      aria-label={`Review status for ${ev.title}`}
                      value={ev.reviewStatus}
                      onChange={(e) => handleStatusChange(ev.id, e.target.value as ReviewStatus)}
                      className="text-xs px-2.5 py-1.5 border border-white/15 rounded-lg bg-[#080D1B] text-[#E2E8F0] shrink-0 cursor-pointer"
                    >
                      {REVIEW_STATUSES.map((st) => (
                        <option key={st} value={st} className="bg-[#0C1426] text-white">
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <p className="text-sm text-[#C7D2E5] leading-relaxed">{ev.description}</p>

                  <div className="pt-2.5 border-t border-white/8">
                    <button
                      type="button"
                      onClick={() => toggleQuote(ev.id)}
                      aria-expanded={expanded}
                      className="flex items-center justify-between w-full text-left text-[11px] font-semibold text-[#60A5FA] hover:text-[#20D5E8] transition-colors cursor-pointer"
                    >
                      <span>Supporting transcript text</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {expanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: EASE_PREMIUM }}
                          className="overflow-hidden"
                        >
                          <p className="text-xs text-[#A6B1C5] italic leading-relaxed mt-2 border-l-2 border-[#20D5E8]/45 pl-3">
                            &ldquo;{ev.supportingText}&rdquo;
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <ConfidenceLabel level={ev.confidence} reason={ev.confidenceReason} showReason />
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
