import { useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Send,
  AlertCircle,
  Sparkles,
  ChevronDown,
  Clock,
  FolderSearch,
  GitCompareArrows,
  ArrowRight,
  Users,
  ShieldAlert,
  HelpCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell,
} from 'recharts';
import type { CaseDetailPayload, EntityCategory, NavSection, ReviewStatus } from '../types';
import { api } from '../api';
import { ConfidenceLabel } from '../components/ConfidenceLabel';
import { EASE_PREMIUM, RippleButton } from '../components/MotionPrimitives';
import { formatShortDate } from '../utils/legalLogic';

interface LegalInsightsViewProps {
  detail: CaseDetailPayload | null;
  loading: boolean;
  onRefreshCase: () => void;
  onNavigate?: (section: NavSection) => void;
}

const ENTITY_CATEGORIES: ('All' | EntityCategory)[] = [
  'All',
  'Person',
  'Organization',
  'Court',
  'Date',
  'Location',
  'Case Reference',
  'Legal Section',
  'Document Reference',
  'Financial Amount',
];

const REVIEW_STATUSES: ReviewStatus[] = ['Unreviewed', 'Verified', 'Flagged', 'Rejected'];

const CHART_PALETTE = ['#477BFF', '#20D5E8', '#8B5CF6', '#34D399', '#60A5FA', '#A78BFA', '#38BDF8', '#FBBF24', '#818CF8'];

export function LegalInsightsView({ detail, loading, onRefreshCase, onNavigate }: LegalInsightsViewProps) {
  const [entityFilter, setEntityFilter] = useState<'All' | EntityCategory>('All');
  const [expandedEvidenceIds, setExpandedEvidenceIds] = useState<Set<string>>(() => new Set());
  const [noteContent, setNoteContent] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const entityChartData = useMemo(() => {
    if (!detail) return [];
    const counts = new Map<string, number>();
    for (const ent of detail.entities) {
      counts.set(ent.category, (counts.get(ent.category) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([category, count]) => ({
        category: category.length > 16 ? `${category.slice(0, 15)}…` : category,
        fullCategory: category,
        count,
      }))
      .sort((a, b) => b.count - a.count);
  }, [detail]);

  if (loading && !detail) {
    return (
      <div className="space-y-6">
        <div className="h-12 w-72 rounded-xl skeleton-shimmer" />
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 h-80 rounded-2xl skeleton-shimmer" />
          <div className="h-80 rounded-2xl skeleton-shimmer" />
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="gradient-border-card rounded-2xl p-12 text-center text-sm text-[#A6B1C5]">
        Select a case to view AI-generated legal insights and extracted entities.
      </div>
    );
  }

  const { case: caseRec, insights, entities, evidence, contradictions, reviewNotes } = detail;
  const visibleEntities =
    entityFilter === 'All' ? entities : entities.filter((e) => e.category === entityFilter);

  const toggleEvidence = (id: string) => {
    setExpandedEvidenceIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleEntityStatus = async (entityId: string, status: ReviewStatus) => {
    setErrorMsg('');
    try {
      await api.updateEntityReview(entityId, status);
      onRefreshCase();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update entity review status.');
    }
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    setNoteSaving(true);
    setErrorMsg('');
    try {
      await api.addReviewNote(caseRec.id, {
        targetType: 'insight',
        content: noteContent.trim(),
      });
      setNoteContent('');
      onRefreshCase();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save review note.');
    } finally {
      setNoteSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#C4B5FD] mb-2">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-60" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-violet-400" />
            </span>
            AI-Assisted Legal Analysis Engine
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            AI Legal Insights & Entity Extraction
          </h1>
          <p className="text-sm text-[#A6B1C5] mt-1">
            {caseRec.title} · <span className="font-mono text-[#20D5E8]">{caseRec.caseNumber}</span>
            {caseRec.isDemo ? ' · Synthetic demo data' : ''}
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono text-[#A6B1C5] tabular-nums">
          <span className="px-3 py-1.5 rounded-lg bg-[#101A30] border border-white/10">
            {entities.length} Entities
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-[#101A30] border border-white/10">
            {evidence.length} Exhibits
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-[#101A30] border border-white/10">
            {contradictions.length} Flagged
          </span>
        </div>
      </div>

      {/* Safeguard Notice */}
      <div className="ai-accent-panel rounded-xl px-4 py-3 text-xs text-[#D5DFF2] leading-relaxed flex items-start gap-2.5">
        <Sparkles className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          AI-assisted review output only. Every finding links to transcript quotations and timestamps. Confidence levels (High, Medium, Low) are qualitative review cues, not statistically calibrated probabilities or legal conclusions.
        </span>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2 text-xs text-rose-200 bg-rose-500/12 border border-rose-400/30 rounded-lg px-4 py-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Executive Summary & Timeline */}
      {!insights ? (
        <div className="gradient-border-card rounded-2xl p-10 text-sm text-[#A6B1C5] text-center">
          Not found in transcript. Legal insights will populate once audio analysis completes.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Left 2 cols: Executive Summary & Key Statements */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, ease: EASE_PREMIUM }}
            className="xl:col-span-2 gradient-border-card rounded-2xl p-6 space-y-6"
          >
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#20D5E8]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-white">Executive Summary</h2>
              </div>
              <p className="text-sm text-[#D6DEEE] leading-relaxed">{insights.executiveSummary}</p>
            </div>

            <div className="pt-5 border-t border-white/8 space-y-2">
              <h3 className="text-sm font-semibold text-white">Case Overview</h3>
              <p className="text-sm text-[#A6B1C5] leading-relaxed">{insights.caseOverview}</p>
            </div>

            <div className="pt-5 border-t border-white/8 space-y-3">
              <h3 className="text-sm font-semibold text-white">Important Statements</h3>
              {insights.importantStatements.length === 0 ? (
                <p className="text-xs text-[#8492AE]">Not found in transcript.</p>
              ) : (
                <ul className="space-y-3">
                  {insights.importantStatements.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-xl bg-[#080D1B]/70 border border-white/8 p-4 space-y-2 hover:border-[#477BFF]/35 transition-colors"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-sm font-medium text-white leading-snug">{item.text}</p>
                        <span className="font-mono text-xs text-[#20D5E8] bg-[#20D5E8]/10 border border-[#20D5E8]/25 px-2 py-0.5 rounded-md tabular-nums whitespace-nowrap">
                          {item.timestamp || 'Not found'}
                        </span>
                      </div>
                      {item.quote && (
                        <p className="text-xs text-[#A6B1C5] italic leading-relaxed border-l-2 border-[#477BFF]/50 pl-3">
                          &ldquo;{item.quote}&rdquo;
                        </p>
                      )}
                      <ConfidenceLabel level={item.confidence} reason={item.confidenceReason} showReason />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </motion.div>

          {/* Right col: Key Participants & Timeline Visualization */}
          <div className="space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.06, ease: EASE_PREMIUM }}
              className="gradient-border-card rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#477BFF]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-white">Key Participants</h2>
              </div>
              {insights.keyParticipants.length === 0 ? (
                <p className="text-xs text-[#8492AE]">Not found in transcript.</p>
              ) : (
                <ul className="divide-y divide-white/8">
                  {insights.keyParticipants.map((p, idx) => (
                    <li key={idx} className="py-2.5 text-xs space-y-1 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{p.label}</span>
                        <span className="font-mono text-[#20D5E8] tabular-nums">{p.evidenceTimestamp}</span>
                      </div>
                      <p className="text-[#A6B1C5] leading-relaxed">{p.roleNote}</p>
                    </li>
                  ))}
                </ul>
              )}
            </motion.div>

            {/* Chronological Timeline Visualization */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.12, ease: EASE_PREMIUM }}
              className="gradient-border-card rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#20D5E8]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-white">Case Event Timeline</h2>
              </div>
              {insights.importantDates.length === 0 ? (
                <p className="text-xs text-[#8492AE]">Not found in transcript.</p>
              ) : (
                <ol className="relative pl-5 space-y-4 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-gradient-to-b before:from-[#477BFF] before:via-[#20D5E8] before:to-violet-500/40">
                  {insights.importantDates.map((d, idx) => (
                    <li key={idx} className="relative text-xs space-y-1">
                      <span
                        className="w-3 h-3 rounded-full bg-[#080D1B] border-2 border-[#20D5E8] shadow-[0_0_10px_rgba(32,213,232,0.55)] absolute -left-[20px] top-0.5"
                        aria-hidden="true"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">{d.dateText}</span>
                        <span className="font-mono text-[#60A5FA] tabular-nums">{d.timestamp}</span>
                      </div>
                      <p className="text-[#A6B1C5] leading-relaxed">{d.context}</p>
                    </li>
                  ))}
                </ol>
              )}
            </motion.div>
          </div>
        </div>
      )}

      {/* Interactive Chart + Evidence Accordion + Contradiction Snapshot */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Entity Distribution Bar Chart */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.35, ease: EASE_PREMIUM }}
          className="xl:col-span-5 gradient-border-card rounded-2xl p-6 flex flex-col justify-between gap-4"
        >
          <div>
            <h2 className="text-base font-semibold text-white">Entity Category Distribution</h2>
            <p className="text-xs text-[#A6B1C5] mt-0.5">
              Frequency of extracted legal references across the transcript
            </p>
          </div>
          {entityChartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-[#8492AE]">
              No extracted entities available to visualize.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={entityChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(166,177,197,0.08)" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: '#8492AE', fontSize: 11 }}
                    axisLine={{ stroke: 'rgba(166,177,197,0.14)' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    width={118}
                    tick={{ fill: '#C7D2E5', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(71, 123, 255, 0.08)' }}
                    contentStyle={{
                      backgroundColor: '#0C1426',
                      border: '1px solid rgba(166,177,197,0.18)',
                      borderRadius: '10px',
                      color: '#fff',
                      fontSize: '12px',
                    }}
                    formatter={(val) => {
                      const n = Number(val ?? 0);
                      return [`${n} item${n === 1 ? '' : 's'}`, 'Extracted'];
                    }}
                  />
                  <Bar dataKey="count" radius={[0, 6, 6, 0]} maxBarSize={22}>
                    {entityChartData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </motion.div>

        {/* Expandable Evidence References */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.35, delay: 0.06, ease: EASE_PREMIUM }}
          className="xl:col-span-7 gradient-border-card rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FolderSearch className="w-4 h-4 text-[#20D5E8]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-white">Expandable Evidence References</h2>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('evidence')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#60A5FA] hover:text-[#20D5E8] transition-colors cursor-pointer"
              >
                Full view
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {evidence.length === 0 ? (
            <p className="text-xs text-[#8492AE]">No evidence references extracted for this case.</p>
          ) : (
            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {evidence.map((ev) => {
                const isOpen = expandedEvidenceIds.has(ev.id);
                return (
                  <div
                    key={ev.id}
                    className={`rounded-xl border transition-colors ${
                      isOpen
                        ? 'bg-[#080D1B]/85 border-[#477BFF]/40'
                        : 'bg-[#080D1B]/55 border-white/8 hover:border-white/18'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleEvidence(ev.id)}
                      aria-expanded={isOpen}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{ev.title}</p>
                        <p className="text-[11px] text-[#8492AE] mt-0.5">
                          {ev.category} · {ev.mentionedBy} ·{' '}
                          <span className="font-mono text-[#20D5E8] tabular-nums">{ev.timestamp}</span>
                        </p>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-[#A6B1C5] shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#20D5E8]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.24, ease: EASE_PREMIUM }}
                          className="overflow-hidden"
                        >
                          <div className="px-4 pb-4 pt-1 border-t border-white/8 space-y-2.5">
                            <p className="text-xs text-[#C7D2E5] leading-relaxed">{ev.description}</p>
                            <p className="text-xs text-[#A6B1C5] italic border-l-2 border-[#20D5E8]/50 pl-3 leading-relaxed">
                              &ldquo;{ev.supportingText}&rdquo;
                            </p>
                            <ConfidenceLabel level={ev.confidence} reason={ev.confidenceReason} showReason />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          )}
        </motion.div>
      </section>

      {/* Contradiction Highlight Cards */}
      {contradictions.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <GitCompareArrows className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <h2 className="text-lg font-semibold text-white">Flagged Contradiction Highlights</h2>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('contradictions')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#60A5FA] hover:text-[#20D5E8] transition-colors cursor-pointer"
              >
                Compare all
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {contradictions.slice(0, 4).map((con) => (
              <article
                key={con.id}
                className="gradient-border-card rounded-2xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-medium text-amber-300">{con.distinctionType}</p>
                    <h3 className="text-sm font-semibold text-white mt-0.5">{con.title}</h3>
                  </div>
                  <span className="font-mono text-[11px] text-[#A6B1C5] tabular-nums whitespace-nowrap">
                    {con.firstTimestamp} / {con.secondTimestamp}
                  </span>
                </div>
                <p className="text-xs text-[#A6B1C5] leading-relaxed">{con.explanation}</p>
                <ConfidenceLabel level={con.confidence} reason={con.confidenceReason} />
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Unanswered Questions, Concerns & Suggested Review */}
      {insights && (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="gradient-border-card rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#60A5FA]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-white">Unanswered Questions</h2>
            </div>
            {insights.unansweredQuestions.length === 0 ? (
              <p className="text-xs text-[#8492AE]">Not found in transcript.</p>
            ) : (
              <ul className="space-y-3">
                {insights.unansweredQuestions.map((q) => (
                  <li key={q.id} className="text-xs space-y-1.5 pb-3 border-b border-white/8 last:border-b-0 last:pb-0">
                    <p className="font-medium text-white leading-relaxed">{q.text}</p>
                    <p className="text-[#20D5E8] font-mono tabular-nums">{q.timestamp}</p>
                    <ConfidenceLabel level={q.confidence} reason={q.confidenceReason} showReason />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="gradient-border-card rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-300" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-white">Potential Review Concerns</h2>
            </div>
            {insights.potentialReviewConcerns.length === 0 ? (
              <p className="text-xs text-[#8492AE]">Not found in transcript.</p>
            ) : (
              <ul className="space-y-3">
                {insights.potentialReviewConcerns.map((c) => (
                  <li key={c.id} className="text-xs space-y-1.5 pb-3 border-b border-white/8 last:border-b-0 last:pb-0">
                    <p className="font-medium text-white leading-relaxed">{c.text}</p>
                    <p className="text-[#20D5E8] font-mono tabular-nums">{c.timestamp}</p>
                    <ConfidenceLabel level={c.confidence} reason={c.confidenceReason} showReason />
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="gradient-border-card rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-300" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-white">Suggested Human Review Areas</h2>
            </div>
            {insights.suggestedHumanReviewAreas.length === 0 ? (
              <p className="text-xs text-[#8492AE]">Not found in transcript.</p>
            ) : (
              <ul className="space-y-2.5 text-xs text-[#C7D2E5] leading-relaxed list-disc pl-4 marker:text-[#20D5E8]">
                {insights.suggestedHumanReviewAreas.map((area, idx) => (
                  <li key={idx}>{area}</li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* Categorized Legal Entities */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">Extracted Legal Entities</h2>
            <p className="text-xs text-[#A6B1C5] mt-0.5">
              Every entity includes supporting verbatim quotation, timestamp, and manual review status
            </p>
          </div>
          <span className="text-xs font-mono text-[#A6B1C5] tabular-nums">
            Showing {visibleEntities.length} of {entities.length}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#0C1426] border border-white/10 rounded-xl">
          {ENTITY_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setEntityFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                entityFilter === cat
                  ? 'bg-[#477BFF]/20 text-white border border-[#477BFF]/45 shadow-sm'
                  : 'text-[#A6B1C5] hover:text-white border border-transparent hover:bg-white/[0.04]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {visibleEntities.length === 0 ? (
          <div className="gradient-border-card rounded-2xl p-10 text-center text-sm text-[#A6B1C5]">
            No entities found in this category.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleEntities.map((ent) => (
              <article
                key={ent.id}
                className="gradient-border-card rounded-2xl p-5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[11.5px] font-medium text-[#8492AE]">
                        {ent.category} ·{' '}
                        <span className="font-mono text-[#20D5E8] tabular-nums">{ent.timestamp}</span>
                      </p>
                      <h3 className="text-base font-semibold text-white mt-0.5">{ent.name}</h3>
                    </div>
                    <select
                      aria-label={`Review status for ${ent.name}`}
                      value={ent.reviewStatus}
                      onChange={(e) => handleEntityStatus(ent.id, e.target.value as ReviewStatus)}
                      className="text-xs px-2.5 py-1.5 border border-white/15 rounded-lg bg-[#080D1B] text-[#E2E8F0] shrink-0 cursor-pointer"
                    >
                      {REVIEW_STATUSES.map((st) => (
                        <option key={st} value={st} className="bg-[#0C1426] text-white">
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="text-xs text-[#C7D2E5] leading-relaxed">{ent.contextNote}</p>
                  <p className="text-xs text-[#A6B1C5] italic leading-relaxed border-t border-white/8 pt-2.5">
                    &ldquo;{ent.quote}&rdquo; — <span className="text-[#D6DEEE] not-italic">{ent.speakerLabel}</span>
                  </p>
                </div>
                <ConfidenceLabel level={ent.confidence} reason={ent.confidenceReason} showReason />
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Human Review Notes */}
      <section className="gradient-border-card rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-white">Human Review Notes</h2>
        <form onSubmit={handleAddNote} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            placeholder="Record a verification note or follow-up question for this case..."
            aria-label="Human review note"
            className="flex-1 px-4 py-2.5 text-sm border border-white/15 rounded-lg bg-[#080D1B]/80 text-white placeholder:text-[#6B7A96]"
          />
          <RippleButton
            type="submit"
            disabled={noteSaving || !noteContent.trim()}
            className="px-5 py-2.5 text-xs font-semibold whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            Add Note
          </RippleButton>
        </form>

        {reviewNotes.length === 0 ? (
          <p className="text-xs text-[#8492AE]">No review notes logged for this case yet.</p>
        ) : (
          <ul className="divide-y divide-white/8">
            {reviewNotes.map((note) => (
              <li key={note.id} className="py-3 text-xs space-y-1">
                <p className="text-white font-medium">
                  {note.authorName}{' '}
                  <span className="font-normal text-[#8492AE]">
                    · {note.authorRole} · {note.targetType} · {formatShortDate(note.createdAt)}
                  </span>
                </p>
                <p className="text-[#C7D2E5] leading-relaxed">{note.content}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
