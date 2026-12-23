import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { Check, Edit3, ShieldAlert } from 'lucide-react';
import type { CaseDetailPayload, SpeakerRecord } from '../types';
import { api } from '../api';
import { formatDuration, getSpeakerDisplayTitle } from '../utils/legalLogic';
import { EASE_PREMIUM, RippleButton, getSpeakerColor } from '../components/MotionPrimitives';

interface SpeakersViewProps {
  detail: CaseDetailPayload | null;
  loading: boolean;
  onRefreshCase: () => void;
}

const ROLE_OPTIONS = [
  'Unknown',
  'Judge',
  'Lawyer',
  'Counsel',
  'Witness',
  'Arbitrator',
  'Expert Witness',
  'Court Clerk',
  'Interpreter',
  'Party Representative',
];

export function SpeakersView({ detail, loading, onRefreshCase }: SpeakersViewProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftLabel, setDraftLabel] = useState('');
  const [draftName, setDraftName] = useState('');
  const [draftRole, setDraftRole] = useState('Unknown');
  const [draftNotes, setDraftNotes] = useState('');
  const [selectedSpeakerKey, setSelectedSpeakerKey] = useState<string>('all');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (loading && !detail) {
    return <div className="h-80 rounded-2xl skeleton-shimmer border border-white/5" />;
  }
  if (!detail) {
    return (
      <div className="gradient-border-card rounded-2xl p-10 text-center text-sm text-[#A6B1C5]">
        Select a case to inspect speaker diarization and assign verified legal roles.
      </div>
    );
  }

  const { case: caseRec, speakers, segments } = detail;

  const startEdit = (sp: SpeakerRecord) => {
    setEditingId(sp.id);
    setDraftLabel(sp.label);
    setDraftName(sp.displayName);
    setDraftRole(sp.assignedRole || 'Unknown');
    setDraftNotes(sp.notes || '');
    setErrorMsg('');
  };

  const handleSave = async () => {
    if (!editingId) return;
    setSaving(true);
    setErrorMsg('');
    try {
      await api.updateSpeaker(editingId, {
        label: draftLabel.trim() || 'Speaker',
        displayName: draftName.trim(),
        assignedRole: draftRole,
        notes: draftNotes.trim(),
        manuallyVerified: draftRole !== 'Unknown',
      });
      setEditingId(null);
      onRefreshCase();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save speaker update.');
    } finally {
      setSaving(false);
    }
  };

  const chartData = speakers.map((sp) => {
    const rawName = sp.displayName || sp.label;
    return {
      name: rawName.length > 20 ? `${rawName.slice(0, 18)}…` : rawName,
      seconds: Math.round(sp.totalDurationSeconds),
      color: getSpeakerColor(sp.speakerKey).hex,
    };
  });

  const visibleSegments =
    selectedSpeakerKey === 'all'
      ? segments
      : segments.filter((s) => s.speakerKey === selectedSpeakerKey);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Speaker Analysis & Diarization</h1>
        <p className="text-sm text-[#A6B1C5] mt-1">
          {caseRec.title} · <span className="font-mono text-[#20D5E8]">{caseRec.caseNumber}</span>
          {caseRec.isDemo ? ' · Synthetic demo data' : ''}
        </p>
      </div>

      <div className="ai-accent-panel rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-[#C7D2E5] leading-relaxed">
        <ShieldAlert className="w-4 h-4 text-[#20D5E8] shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Legal roles are never inferred automatically from voice alone. Newly transcribed speakers default to <strong className="text-white">Unknown</strong> until a human reviewer verifies and assigns their role below.
        </span>
      </div>

      {errorMsg && (
        <div className="text-xs text-rose-200 bg-rose-500/12 border border-rose-500/30 rounded-lg px-4 py-2.5">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
          {speakers.map((sp, idx) => {
            const isEditing = editingId === sp.id;
            const color = getSpeakerColor(sp.speakerKey);
            return (
              <motion.div
                key={sp.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: idx * 0.05, ease: EASE_PREMIUM }}
                className="gradient-border-card rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <div>
                      <label htmlFor={`sp-label-${sp.id}`} className="block text-[11px] font-semibold text-[#A6B1C5] mb-1">
                        Speaker label
                      </label>
                      <input
                        id={`sp-label-${sp.id}`}
                        type="text"
                        value={draftLabel}
                        onChange={(e) => setDraftLabel(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm text-white bg-[#080D1B] border border-white/15 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor={`sp-role-${sp.id}`} className="block text-[11px] font-semibold text-[#A6B1C5] mb-1">
                        Assigned legal role
                      </label>
                      <select
                        id={`sp-role-${sp.id}`}
                        value={draftRole}
                        onChange={(e) => setDraftRole(e.target.value)}
                        className="w-full px-3 py-1.5 text-sm text-white bg-[#080D1B] border border-white/15 rounded-lg"
                      >
                        {ROLE_OPTIONS.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`sp-name-${sp.id}`} className="block text-[11px] font-semibold text-[#A6B1C5] mb-1">
                        Optional display name
                      </label>
                      <input
                        id={`sp-name-${sp.id}`}
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        placeholder="e.g. Presiding Officer"
                        className="w-full px-3 py-1.5 text-sm text-white bg-[#080D1B] border border-white/15 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor={`sp-notes-${sp.id}`} className="block text-[11px] font-semibold text-[#A6B1C5] mb-1">
                        Verification note
                      </label>
                      <input
                        id={`sp-notes-${sp.id}`}
                        type="text"
                        value={draftNotes}
                        onChange={(e) => setDraftNotes(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs text-white bg-[#080D1B] border border-white/15 rounded-lg"
                      />
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <RippleButton type="button" onClick={handleSave} disabled={saving} className="px-3 py-1.5 text-xs font-semibold">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Save role
                      </RippleButton>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 text-xs font-medium text-[#C7D2E5] bg-white/6 rounded-lg hover:bg-white/12 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className={`inline-flex items-center gap-1.5 text-xs font-mono ${color.text}`}>
                            <span className={`w-2 h-2 rounded-full ${color.dot}`} aria-hidden="true" />
                            {sp.label}
                          </span>
                          <h2 className="text-base font-semibold text-white mt-1">
                            {getSpeakerDisplayTitle(sp, sp.speakerKey)}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => startEdit(sp)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#20D5E8] hover:text-white whitespace-nowrap cursor-pointer"
                          aria-label={`Edit ${sp.label}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          Edit
                        </button>
                      </div>
                      <p className="text-xs font-mono text-[#A6B1C5] tabular-nums">
                        {sp.segmentCount} turns · {formatDuration(sp.totalDurationSeconds)} ·{' '}
                        <span className={sp.manuallyVerified ? 'text-teal-300 font-sans font-medium' : 'text-amber-300 font-sans font-medium'}>
                          {sp.manuallyVerified ? 'Verified' : 'Needs role check'}
                        </span>
                      </p>
                      {sp.notes && <p className="text-xs text-[#8492AE] leading-relaxed pt-0.5">{sp.notes}</p>}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setSelectedSpeakerKey(selectedSpeakerKey === sp.speakerKey ? 'all' : sp.speakerKey)
                      }
                      className="text-left text-xs font-semibold text-[#477BFF] hover:text-[#20D5E8] transition-colors cursor-pointer"
                    >
                      {selectedSpeakerKey === sp.speakerKey ? 'Showing turns below (click to clear)' : 'Filter speaker turns below'}
                    </button>
                  </>
                )}
              </motion.div>
            );
          })}
        </div>

        <div className="gradient-border-card rounded-2xl p-5">
          <h2 className="text-base font-semibold text-white">Speaking Duration (Seconds)</h2>
          <p className="text-xs text-[#A6B1C5] mt-0.5 mb-4">Estimated cumulative time per speaker</p>
          {chartData.length === 0 ? (
            <p className="text-xs text-[#A6B1C5] py-12 text-center">No speaker metrics available.</p>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 16, left: 6, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(166,177,197,0.12)" horizontal={false} />
                  <XAxis type="number" tick={{ fill: '#A6B1C5', fontSize: 11 }} axisLine={{ stroke: 'rgba(166,177,197,0.2)' }} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={132} tick={{ fill: '#E2E8F0', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0A1124',
                      border: '1px solid rgba(166,177,197,0.2)',
                      borderRadius: '10px',
                      color: '#FFFFFF',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="seconds" name="Seconds" radius={[0, 6, 6, 0]} barSize={22}>
                    {chartData.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      <section className="gradient-border-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-white">Speaker-Wise Conversation</h2>
          <div className="flex flex-wrap gap-1 p-1 bg-[#080D1B] border border-white/10 rounded-lg">
            <button
              type="button"
              onClick={() => setSelectedSpeakerKey('all')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                selectedSpeakerKey === 'all' ? 'bg-[#172544] text-white' : 'text-[#A6B1C5] hover:text-white'
              }`}
            >
              All
            </button>
            {speakers.map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => setSelectedSpeakerKey(sp.speakerKey)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  selectedSpeakerKey === sp.speakerKey ? 'bg-[#172544] text-white' : 'text-[#A6B1C5] hover:text-white'
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>
        <ol className="divide-y divide-white/6">
          {visibleSegments.map((seg) => {
            const sp = speakers.find((x) => x.speakerKey === seg.speakerKey);
            const color = getSpeakerColor(seg.speakerKey);
            return (
              <li key={seg.id} className="px-5 py-4 hover:bg-white/[0.025] transition-colors">
                <p className="text-xs font-semibold flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[#20D5E8] tabular-nums">{seg.timestamp}</span>
                  <span className={color.text}>{getSpeakerDisplayTitle(sp, seg.speakerKey)}</span>
                </p>
                <p className="text-sm text-[#E2E8F0] mt-1.5 leading-relaxed">{seg.text}</p>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
