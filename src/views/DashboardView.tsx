import { motion } from 'framer-motion';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { ArrowRight, Download, Upload, AlertCircle, Sparkles } from 'lucide-react';
import type { DashboardSummary, NavSection, User } from '../types';
import { api } from '../api';
import { formatFileSize, formatShortDate } from '../utils/legalLogic';
import { AnimatedCounter, EASE_PREMIUM, RippleButton } from '../components/MotionPrimitives';

interface DashboardViewProps {
  summary: DashboardSummary | null;
  user: User | null;
  loading: boolean;
  error: string;
  onSelectCase: (caseId: string, navigateTo?: NavSection) => void;
  onNavigate: (section: NavSection) => void;
}

export function DashboardView({
  summary,
  user,
  loading,
  error,
  onSelectCase,
  onNavigate,
}: DashboardViewProps) {
  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl skeleton-shimmer border border-white/5" />
          ))}
        </div>
        <div className="h-80 rounded-2xl skeleton-shimmer border border-white/5" />
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="glass-surface border-rose-500/35 rounded-2xl p-6 flex items-start gap-3 text-rose-200">
        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-400" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-semibold text-white">Unable to load dashboard</h2>
          <p className="text-sm text-rose-200/90 mt-1">{error}</p>
        </div>
      </div>
    );
  }

  if (!summary) return null;

  const kpis = [
    { label: 'Total cases', value: summary.totalCases, sub: summary.hasDemoData ? 'Includes synthetic demo data' : 'Active workspace', accent: 'text-[#477BFF]' },
    { label: 'Audio recordings', value: summary.totalRecordings, sub: 'Uploaded & indexed files', accent: 'text-[#20D5E8]' },
    { label: 'Completed transcriptions', value: summary.completedTranscriptions, sub: 'Ready for human review', accent: 'text-teal-300' },
    { label: 'Processing recordings', value: summary.processingRecordings, sub: 'Queued or in progress', accent: 'text-violet-300' },
    { label: 'Identified speakers', value: summary.totalSpeakers, sub: 'Roles verified manually', accent: 'text-[#477BFF]' },
    { label: 'Detected legal entities', value: summary.totalEntities, sub: 'With timestamped quotes', accent: 'text-[#20D5E8]' },
    { label: 'Evidence references', value: summary.totalEvidence, sub: 'Unverified mentions', accent: 'text-violet-300' },
    { label: 'Potential contradictions', value: summary.totalContradictions, sub: 'Flagged for comparison', accent: 'text-amber-300' },
  ];

  const totalFindings = summary.confidenceBreakdown.reduce((s, x) => s + x.count, 0);
  const firstName = user?.name?.split(' ')[0];

  return (
    <div className="space-y-8">
      {/* Welcome Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {firstName ? `Welcome back, ${firstName}` : 'Dashboard Overview'}
          </h1>
          <p className="text-sm text-[#A6B1C5] mt-1">
            Courtroom audio review workspace · AI-assisted analysis only, not legal advice.
            {summary.hasDemoData ? ' Fictional demo cases are labeled below.' : ''}
          </p>
        </div>
        <RippleButton
          onClick={() => onNavigate('upload')}
          className="px-4 py-2.5 text-sm font-semibold rounded-xl whitespace-nowrap shrink-0"
        >
          <Upload className="w-4 h-4" aria-hidden="true" />
          Upload Audio
        </RippleButton>
      </div>

      {/* Animated KPI Grid */}
      <section aria-label="Workspace metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((item, idx) => (
          <motion.div
            key={item.label}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, delay: idx * 0.04, ease: EASE_PREMIUM }}
            whileHover={{ y: -3 }}
            className="gradient-border-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between"
          >
            <p className="text-xs font-medium text-[#A6B1C5]">{item.label}</p>
            <p className={`font-mono text-3xl font-semibold tabular-nums mt-2 tracking-tight ${item.accent}`}>
              <AnimatedCounter value={item.value} />
            </p>
            <p className="text-[11.5px] text-[#8492AE] mt-1.5">{item.sub}</p>
          </motion.div>
        ))}
      </section>

      {/* Main Analytics Row */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.44, delay: 0.14, ease: EASE_PREMIUM }}
          className="xl:col-span-2 gradient-border-card rounded-2xl p-5 sm:p-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-semibold text-white">Transcription & Analysis Activity</h2>
              <p className="text-xs text-[#A6B1C5] mt-0.5">
                Transcript segments and extracted findings across recent cases
              </p>
            </div>
            <span className="text-xs text-[#A6B1C5] whitespace-nowrap">
              <span className="text-[#477BFF] font-medium">Blue:</span> Segments ·{' '}
              <span className="text-[#20D5E8] font-medium">Cyan:</span> Findings
            </span>
          </div>

          {summary.activitySeries.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-[#A6B1C5]">
              No transcription activity yet. Upload an audio file to get started.
            </div>
          ) : (
            <div className="h-64 w-full" data-testid="activity-chart">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.activitySeries} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(166,177,197,0.12)" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#A6B1C5', fontSize: 11 }} axisLine={{ stroke: 'rgba(166,177,197,0.2)' }} tickLine={false} />
                  <YAxis tick={{ fill: '#A6B1C5', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    cursor={{ fill: 'rgba(71, 123, 255, 0.08)' }}
                    contentStyle={{
                      backgroundColor: '#0A1124',
                      border: '1px solid rgba(166,177,197,0.2)',
                      borderRadius: '10px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="segments" name="Transcript segments" fill="#477BFF" radius={[6, 6, 0, 0]} maxBarSize={36} isAnimationActive />
                  <Bar dataKey="findings" name="Extracted findings" fill="#20D5E8" radius={[6, 6, 0, 0]} maxBarSize={36} isAnimationActive />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </motion.div>

        {/* AI Confidence Overview */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.44, delay: 0.2, ease: EASE_PREMIUM }}
          className="ai-accent-panel rounded-2xl p-5 sm:p-6 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-violet-300" aria-hidden="true" />
              <h2 className="text-base font-semibold text-white">Legal Insights Overview</h2>
            </div>
            <p className="text-xs text-[#A6B1C5] mt-1">
              Qualitative confidence cues across {totalFindings} extracted items
            </p>

            <div className="mt-5 space-y-4">
              {summary.confidenceBreakdown.map((row) => {
                const pct = totalFindings > 0 ? Math.round((row.count / totalFindings) * 100) : 0;
                const barGradient =
                  row.level === 'High'
                    ? 'linear-gradient(90deg, #14B8A6, #20D5E8)'
                    : row.level === 'Medium'
                    ? 'linear-gradient(90deg, #D97706, #FBBF24)'
                    : 'linear-gradient(90deg, #E11D48, #FB7185)';
                return (
                  <div key={row.level} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-white">{row.level} confidence</span>
                      <span className="font-mono text-[#A6B1C5] tabular-nums">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full bg-[#080D1B]/70 rounded-full overflow-hidden">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: barGradient }}
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.75, delay: 0.25, ease: EASE_PREMIUM }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 pt-5 border-t border-white/10">
              <h3 className="text-xs font-semibold text-white mb-3">Top entity categories</h3>
              <ul className="space-y-2">
                {summary.entityDistribution.slice(0, 5).map((item) => (
                  <li key={item.category} className="flex items-center justify-between text-xs">
                    <span className="text-[#A6B1C5]">{item.category}</span>
                    <span className="font-mono font-medium text-white tabular-nums">{item.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('insights')}
            className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-[#20D5E8] hover:text-white transition-colors cursor-pointer"
          >
            Open Legal Insights
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </motion.div>
      </section>

      {/* Recent Cases + Processing & Reports */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 gradient-border-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">Recent Case Activity</h2>
            <button
              type="button"
              onClick={() => onNavigate('transcriptions')}
              className="text-xs font-medium text-[#20D5E8] hover:text-white whitespace-nowrap cursor-pointer"
            >
              View transcripts
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/8 bg-white/[0.02] text-[11.5px] font-semibold text-[#A6B1C5]">
                  <th className="py-3 px-5">Case</th>
                  <th className="py-3 px-4 whitespace-nowrap">Hearing date</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6 text-sm">
                {summary.recentCases.map((c) => (
                  <tr key={c.id} className="hover:bg-white/[0.03] transition-colors">
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-white">{c.title}</p>
                      <p className="text-xs text-[#8492AE] mt-0.5 font-mono">
                        {c.caseNumber}
                        <span className="font-sans"> · {c.courtName || 'Unspecified forum'}</span>
                        {c.isDemo && <span className="font-sans text-[#20D5E8]/85 font-medium"> · Demo data</span>}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#A6B1C5] font-mono tabular-nums whitespace-nowrap">
                      {c.hearingDate || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          c.status === 'Completed'
                            ? 'text-teal-300 font-medium'
                            : c.status === 'Failed'
                            ? 'text-rose-300 font-medium'
                            : 'text-amber-300 font-medium'
                        }
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectCase(c.id, 'transcriptions')}
                        className="text-xs font-semibold text-[#477BFF] hover:text-[#20D5E8] transition-colors cursor-pointer"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6">
          {/* Audio Processing Progress Cards */}
          <div className="gradient-border-card rounded-2xl p-5">
            <h2 className="text-base font-semibold text-white mb-3">Audio Processing</h2>
            {summary.recentJobs.length === 0 ? (
              <p className="text-xs text-[#A6B1C5]">No background jobs queued yet.</p>
            ) : (
              <ul className="divide-y divide-white/8">
                {summary.recentJobs.slice(0, 4).map((job) => (
                  <li key={job.id} className="py-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-white truncate pr-2">{job.currentStep}</span>
                      <span className="font-mono tabular-nums text-[#20D5E8] shrink-0">
                        {job.progress}%
                      </span>
                    </div>
                    <div className="h-1.5 bg-[#080D1B] rounded-full overflow-hidden">
                      <motion.div
                        className="h-full rounded-full"
                        style={{
                          background:
                            job.status === 'failed'
                              ? '#F43F5E'
                              : job.status === 'completed'
                              ? 'linear-gradient(90deg, #14B8A6, #20D5E8)'
                              : 'linear-gradient(90deg, #477BFF, #8B5CF6, #20D5E8)',
                        }}
                        initial={{ width: 0 }}
                        animate={{ width: `${job.progress}%` }}
                        transition={{ duration: 0.65, ease: EASE_PREMIUM }}
                      />
                    </div>
                    <p className="text-[11px] text-[#8492AE] font-mono">
                      {job.status} · updated {formatShortDate(job.updatedAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Recent Reports */}
          <div className="gradient-border-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-white">Recent Reports</h2>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-medium text-[#20D5E8] hover:text-white cursor-pointer"
              >
                All reports
              </button>
            </div>
            {summary.recentReports.length === 0 ? (
              <p className="text-xs text-[#A6B1C5]">No PDF reports generated yet.</p>
            ) : (
              <ul className="divide-y divide-white/8">
                {summary.recentReports.map((rep) => (
                  <li key={rep.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-white truncate">{rep.caseTitle}</p>
                      <p className="text-[11px] text-[#8492AE] font-mono">
                        {rep.caseNumber} · {rep.pageCount}p · {formatFileSize(rep.sizeBytes)}
                      </p>
                    </div>
                    <a
                      href={api.getReportDownloadUrl(rep.id)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#477BFF] hover:text-[#20D5E8] shrink-0 whitespace-nowrap"
                      aria-label={`Download PDF report for ${rep.caseNumber}`}
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      PDF
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
