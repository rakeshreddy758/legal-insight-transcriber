import { useState } from 'react';
import { motion } from 'framer-motion';
import { FileDown, Loader2, AlertCircle, Download, CheckCircle2, FileText } from 'lucide-react';
import type { CaseDetailPayload, ReportRecord } from '../types';
import { api } from '../api';
import { EASE_PREMIUM, RippleButton } from '../components/MotionPrimitives';
import { formatFileSize, formatShortDate } from '../utils/legalLogic';

interface ReportsViewProps {
  detail: CaseDetailPayload | null;
  allReports: ReportRecord[];
  onRefreshReports: () => void;
}

const INCLUDED_SECTIONS = [
  '1. Case information',
  '2. Audio information',
  '3. Executive summary',
  '4. Complete transcript',
  '5. Speaker analysis',
  '6. Extracted legal entities',
  '7. Evidence references',
  '8. Potential contradictions',
  '9. AI-generated legal insights',
  '10. Confidence indicators',
  '11. Human review notes',
  '12. Limitations and disclaimer',
];

export function ReportsView({ detail, allReports, onRefreshReports }: ReportsViewProps) {
  const [includeTranscript, setIncludeTranscript] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleGenerate = async () => {
    if (!detail) return;
    setGenerating(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const report = await api.generateReport(detail.case.id, includeTranscript);
      setSuccessMsg(
        `Generated PDF report (${report.pageCount} pages, ${formatFileSize(report.sizeBytes)}) for ${report.caseNumber}.`
      );
      onRefreshReports();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate PDF report.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Structured PDF Reports</h1>
        <p className="text-sm text-[#A6B1C5] mt-1">
          Generate downloadable academic-grade PDF analysis reports with timestamps, confidence notes, review records, and disclaimers.
        </p>
      </div>

      {/* Generator Panel */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: EASE_PREMIUM }}
        className="gradient-border-card rounded-2xl p-6 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-white">
              {detail ? `Generate report for ${detail.case.title}` : 'Select a case to generate a report'}
            </h2>
            {detail && (
              <p className="text-xs text-[#A6B1C5] font-mono tabular-nums">
                <span className="text-[#20D5E8]">{detail.case.caseNumber}</span> · {detail.segments.length} transcript turns ·{' '}
                {detail.entities.length} entities · {detail.evidence.length} evidence refs ·{' '}
                {detail.contradictions.length} comparisons
              </p>
            )}
          </div>

          <RippleButton
            type="button"
            onClick={handleGenerate}
            disabled={!detail || generating}
            className="px-5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Generating PDF...
              </>
            ) : (
              <>
                <FileDown className="w-4 h-4" aria-hidden="true" />
                Generate PDF Report
              </>
            )}
          </RippleButton>
        </div>

        <label className="inline-flex items-center gap-2.5 text-xs text-[#C7D2E5] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={includeTranscript}
            onChange={(e) => setIncludeTranscript(e.target.checked)}
            className="w-4 h-4 rounded border-white/25 bg-[#080D1B] accent-[#477BFF]"
          />
          Include complete timestamped transcript in the PDF export
        </label>

        {errorMsg && (
          <div className="flex items-start gap-2 text-xs text-rose-200 bg-rose-500/12 border border-rose-400/30 rounded-lg px-4 py-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start gap-2 text-xs text-teal-200 bg-teal-500/12 border border-teal-400/30 rounded-lg px-4 py-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-teal-300" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="pt-4 border-t border-white/8">
          <p className="text-xs font-semibold text-[#C7D2E5] mb-3">Sections included in every PDF report</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 text-xs text-[#A6B1C5]">
            {INCLUDED_SECTIONS.map((s) => (
              <span key={s} className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#477BFF]/80 shrink-0" aria-hidden="true" />
                {s}
              </span>
            ))}
          </div>
        </div>
      </motion.section>

      {/* Generated Reports Table */}
      <section className="gradient-border-card rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#20D5E8]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-white">Generated Report Archive</h2>
          </div>
          <span className="text-xs font-mono text-[#8492AE] tabular-nums">{allReports.length} total</span>
        </div>

        {allReports.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#A6B1C5]">
            No PDF reports have been generated yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/8 bg-[#080D1B]/60 text-[11.5px] font-semibold text-[#A6B1C5]">
                  <th className="py-3 px-6">Case</th>
                  <th className="py-3 px-4 whitespace-nowrap">Generated</th>
                  <th className="py-3 px-4 whitespace-nowrap">Prepared by</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Size</th>
                  <th className="py-3 px-6 text-right whitespace-nowrap">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-sm">
                {allReports.map((rep) => (
                  <tr key={rep.id} className="hover:bg-white/[0.03] transition-colors">
                    <td className="py-3.5 px-6">
                      <p className="font-medium text-white">{rep.caseTitle}</p>
                      <p className="text-xs text-[#8492AE] font-mono">
                        <span className="text-[#20D5E8]">{rep.caseNumber}</span>
                        <span className="font-sans">
                          {' '}· {rep.pageCount} pages · {rep.includesTranscript ? 'Full transcript' : 'Summary only'}
                          {rep.isDemo ? ' · Demo data' : ''}
                        </span>
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#A6B1C5] font-mono tabular-nums whitespace-nowrap">
                      {formatShortDate(rep.generatedAt)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#C7D2E5] whitespace-nowrap">{rep.generatedBy}</td>
                    <td className="py-3.5 px-4 text-xs text-[#A6B1C5] font-mono tabular-nums text-right whitespace-nowrap">
                      {formatFileSize(rep.sizeBytes)}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <a
                        href={api.getReportDownloadUrl(rep.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#60A5FA] hover:text-[#20D5E8] transition-colors"
                        aria-label={`Download PDF report for ${rep.caseTitle}`}
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        Download PDF
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
