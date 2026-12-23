import { useState } from 'react';
import { motion } from 'framer-motion';
import { Trash2, ShieldCheck, AlertCircle, Info, Cpu, CheckCircle2 } from 'lucide-react';
import type { CaseRecord, ServiceStatus, User } from '../types';
import { api } from '../api';
import { EASE_PREMIUM, RippleButton } from '../components/MotionPrimitives';
import { formatShortDate } from '../utils/legalLogic';

interface SettingsViewProps {
  serviceStatus: ServiceStatus | null;
  cases: CaseRecord[];
  user: User | null;
  onOpenAuth: () => void;
  onCaseDeleted: () => void;
}

export function SettingsView({ serviceStatus, cases, user, onOpenAuth, onCaseDeleted }: SettingsViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleDelete = async (caseId: string) => {
    setDeleting(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await api.deleteCase(caseId);
      setConfirmDeleteId(null);
      setSuccessMsg('Case record and associated files permanently deleted.');
      onCaseDeleted();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete case.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Settings & System Architecture</h1>
        <p className="text-sm text-[#A6B1C5] mt-1">
          Runtime configuration overview, responsible AI safeguards, account access, and data deletion controls.
        </p>
      </div>

      {/* Account & RBAC */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: EASE_PREMIUM }}
        className="gradient-border-card rounded-2xl p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-lg bg-[#477BFF]/15 border border-[#477BFF]/35 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-[#20D5E8]" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-white">Reviewer Account & Access Control</h2>
              <p className="text-xs text-[#A6B1C5] mt-1 leading-relaxed">
                {user
                  ? `Signed in as ${user.name} (${user.email}) · Role: ${user.role}`
                  : 'Not signed in. Demo cases are readable without login; sign in to delete records or manage uploaded cases.'}
              </p>
            </div>
          </div>
          {!user && (
            <RippleButton
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Sign in / Register
            </RippleButton>
          )}
        </div>
      </motion.section>

      {/* Live Preview vs Production Capstone Backend */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.05, ease: EASE_PREMIUM }}
        className="gradient-border-card rounded-2xl p-6 space-y-5"
      >
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-[#60A5FA]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-white">Runtime Engine & Configured Models</h2>
        </div>
        {serviceStatus ? (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl bg-[#080D1B]/65 border border-white/8 p-3.5">
              <dt className="text-[#8492AE]">Active runtime</dt>
              <dd className="font-medium text-white mt-1">{serviceStatus.runtimeEngine}</dd>
            </div>
            <div className="rounded-xl bg-[#080D1B]/65 border border-white/8 p-3.5">
              <dt className="text-[#8492AE]">Gemini API availability</dt>
              <dd
                className={`font-medium mt-1 ${
                  serviceStatus.geminiConfigured ? 'text-teal-300' : 'text-amber-300'
                }`}
              >
                {serviceStatus.geminiConfigured
                  ? 'Configured via server environment'
                  : 'Not configured (check Settings > Secrets)'}
              </dd>
            </div>
            <div className="rounded-xl bg-[#080D1B]/65 border border-white/8 p-3.5">
              <dt className="text-[#8492AE]">Speech transcription model</dt>
              <dd className="font-mono text-[#20D5E8] mt-1">{serviceStatus.transcriptionModel}</dd>
            </div>
            <div className="rounded-xl bg-[#080D1B]/65 border border-white/8 p-3.5">
              <dt className="text-[#8492AE]">Legal analysis model</dt>
              <dd className="font-mono text-[#20D5E8] mt-1">{serviceStatus.analysisModel}</dd>
            </div>
            <div className="rounded-xl bg-[#080D1B]/65 border border-white/8 p-3.5">
              <dt className="text-[#8492AE]">Max inline upload size</dt>
              <dd className="font-mono text-white mt-1 tabular-nums">{serviceStatus.maxUploadMb} MB</dd>
            </div>
            <div className="rounded-xl bg-[#080D1B]/65 border border-white/8 p-3.5">
              <dt className="text-[#8492AE]">Python capstone package</dt>
              <dd className="font-mono text-[#C7D2E5] mt-1">{serviceStatus.pythonBackendPath}</dd>
            </div>
          </dl>
        ) : (
          <div className="h-28 rounded-xl skeleton-shimmer" />
        )}

        {serviceStatus && serviceStatus.limitations.length > 0 && (
          <div className="pt-4 border-t border-white/8 space-y-2.5">
            <h3 className="text-xs font-semibold text-[#C7D2E5] flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#20D5E8]" aria-hidden="true" />
              Environment Notes & Limitations
            </h3>
            <ul className="space-y-1.5 text-xs text-[#A6B1C5] list-disc pl-4 leading-relaxed marker:text-[#477BFF]">
              {serviceStatus.limitations.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        )}
      </motion.section>

      {/* Data Retention & Case Deletion */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1, ease: EASE_PREMIUM }}
        className="gradient-border-card rounded-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-white/8">
          <h2 className="text-base font-semibold text-white">Data Management & Deletion</h2>
          <p className="text-xs text-[#A6B1C5] mt-0.5">
            Permanently remove confidential recordings, transcripts, and derived analysis records. Requires authentication.
          </p>
        </div>

        {errorMsg && (
          <div className="mx-6 mt-4 flex items-start gap-2 text-xs text-rose-200 bg-rose-500/12 border border-rose-400/30 rounded-lg px-4 py-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="mx-6 mt-4 flex items-start gap-2 text-xs text-teal-200 bg-teal-500/12 border border-teal-400/30 rounded-lg px-4 py-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-teal-300" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        <ul className="divide-y divide-white/8">
          {cases.map((c) => (
            <li
              key={c.id}
              className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
            >
              <div>
                <p className="text-sm font-medium text-white">{c.title}</p>
                <p className="text-xs text-[#8492AE] font-mono">
                  <span className="text-[#20D5E8]">{c.caseNumber}</span>
                  <span className="font-sans">
                    {' '}· Created {formatShortDate(c.createdAt)}
                    {c.isDemo ? ' · Demo data' : ''}
                  </span>
                </p>
              </div>

              {confirmDeleteId === c.id ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => handleDelete(c.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {deleting ? 'Deleting...' : 'Confirm delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="px-3 py-1.5 text-xs font-medium text-[#C7D2E5] bg-white/8 hover:bg-white/15 rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(c.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-300 border border-rose-400/30 hover:bg-rose-500/12 rounded-lg shrink-0 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Delete case
                </button>
              )}
            </li>
          ))}
        </ul>
      </motion.section>
    </div>
  );
}
