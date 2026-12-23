import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Search, Download, Edit3, Check, X, RotateCcw, Play } from 'lucide-react';
import type { CaseDetailPayload, TranscriptSegment } from '../types';
import { api } from '../api';
import { ConfidenceLabel } from '../components/ConfidenceLabel';
import { EASE_PREMIUM, RippleButton, getSpeakerColor } from '../components/MotionPrimitives';
import {
  buildTranscriptPlainText,
  filterTranscriptSegments,
  formatDuration,
  formatFileSize,
  getSpeakerDisplayTitle,
} from '../utils/legalLogic';

interface TranscriptionsViewProps {
  detail: CaseDetailPayload | null;
  loading: boolean;
  onRefreshCase: () => void;
}

export function TranscriptionsView({ detail, loading, onRefreshCase }: TranscriptionsViewProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const segRefs = useRef<Record<string, HTMLLIElement | null>>({});
  const [activeSegId, setActiveSegId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [speakerFilter, setSpeakerFilter] = useState('all');
  const [showRaw, setShowRaw] = useState(false);
  const [editingSegId, setEditingSegId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editSpeakerKey, setEditSpeakerKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (loading && !detail) {
    return <div className="h-96 rounded-2xl skeleton-shimmer border border-white/5" />;
  }
  if (!detail) {
    return (
      <div className="gradient-border-card rounded-2xl p-10 text-center text-sm text-[#A6B1C5]">
        Select a case from the top selector or upload a courtroom recording to view its transcript.
      </div>
    );
  }

  const { case: caseRec, audioFile, transcription, segments, speakers } = detail;
  const speakerMap = new Map(speakers.map((s) => [s.speakerKey, s]));
  const filtered = filterTranscriptSegments(segments, search, speakerFilter);

  const jumpToSegment = (seg: TranscriptSegment) => {
    setActiveSegId(seg.id);
    if (audioRef.current && audioFile?.hasPlayableFile) {
      audioRef.current.currentTime = seg.startSeconds;
      void audioRef.current.play().catch(() => {});
    }
    segRefs.current[seg.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleAudioTimeUpdate = () => {
    const t = audioRef.current?.currentTime ?? 0;
    const match = segments.find((s) => t >= s.startSeconds && t <= s.endSeconds);
    if (match && match.id !== activeSegId) {
      setActiveSegId(match.id);
    }
  };

  const startEdit = (seg: TranscriptSegment) => {
    setEditingSegId(seg.id);
    setEditText(seg.text);
    setEditSpeakerKey(seg.speakerKey);
    setErrorMsg('');
  };

  const saveEdit = async () => {
    if (!editingSegId || !editText.trim()) return;
    setSaving(true);
    setErrorMsg('');
    try {
      await api.updateSegment(editingSegId, { text: editText.trim(), speakerKey: editSpeakerKey });
      setEditingSegId(null);
      onRefreshCase();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save segment edit.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportTxt = () => {
    const content = buildTranscriptPlainText(caseRec, segments, speakers);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${caseRec.caseNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}_transcript.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Speaker-Aware Transcript</h1>
          <p className="text-sm text-[#A6B1C5] mt-1">
            {caseRec.title} · <span className="font-mono text-[#20D5E8]">{caseRec.caseNumber}</span>
            {caseRec.isDemo ? ' · Synthetic demo data' : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRaw((v) => !v)}
            className="px-3.5 py-2 text-xs font-medium text-[#C7D2E5] bg-[#101A30] border border-white/12 rounded-lg hover:border-[#477BFF]/50 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            {showRaw ? 'Show segmented view' : 'View original raw text'}
          </button>
          <RippleButton
            onClick={handleExportTxt}
            disabled={segments.length === 0}
            className="px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export TXT
          </RippleButton>
        </div>
      </div>

      {/* Speaker Identification Quick Cards */}
      {speakers.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {speakers.map((sp) => {
            const color = getSpeakerColor(sp.speakerKey);
            const selected = speakerFilter === sp.speakerKey;
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => setSpeakerFilter(selected ? 'all' : sp.speakerKey)}
                className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer ${
                  selected
                    ? `${color.bg} ${color.border} shadow-sm`
                    : 'bg-[#101A30] border-white/10 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center gap-2 text-xs font-semibold ${color.text}`}>
                    <span className={`w-2 h-2 rounded-full ${color.dot}`} aria-hidden="true" />
                    {sp.label}
                  </span>
                  <span className="font-mono text-[11px] text-[#A6B1C5] tabular-nums">
                    {sp.segmentCount} turns · {formatDuration(sp.totalDurationSeconds)}
                  </span>
                </div>
                <p className="text-xs text-white/90 mt-1 truncate">
                  {getSpeakerDisplayTitle(sp, sp.speakerKey)}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Audio Playback Bar */}
      {audioFile && (
        <div className="gradient-border-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="text-xs text-[#A6B1C5] space-y-1">
            <p className="font-semibold text-white">{audioFile.originalName}</p>
            <p className="font-mono tabular-nums">
              {formatFileSize(audioFile.sizeBytes)} · {formatDuration(audioFile.durationSeconds)} ·{' '}
              {transcription?.provider || 'Pending'} · {transcription?.wordCount || 0} words
            </p>
          </div>
          {audioFile.hasPlayableFile ? (
            <audio
              ref={audioRef}
              controls
              src={`/api/audio/${encodeURIComponent(caseRec.id)}/stream`}
              onTimeUpdate={handleAudioTimeUpdate}
              className="w-full lg:w-[420px] h-10"
            >
              Audio playback unavailable.
            </audio>
          ) : (
            <p className="text-xs text-[#8492AE] italic">
              Click any segment below to highlight it. Upload audio for live playback seeking.
            </p>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="text-xs text-rose-200 bg-rose-500/12 border border-rose-500/30 rounded-lg px-4 py-2.5">
          {errorMsg}
        </div>
      )}

      {showRaw ? (
        <div className="gradient-border-card rounded-2xl p-6 space-y-3">
          <h2 className="text-sm font-semibold text-white">Original Preserved Raw Transcript</h2>
          <p className="text-sm text-[#C7D2E5] leading-relaxed whitespace-pre-wrap">
            {transcription?.rawTranscript || 'Not found in transcript.'}
          </p>
        </div>
      ) : (
        <div className="gradient-border-card rounded-2xl overflow-hidden">
          {/* Search & Filter Toolbar */}
          <div className="p-4 border-b border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 bg-[#0C1426]">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8492AE] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search transcript text or timestamps..."
                aria-label="Search transcript"
                className="w-full pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 bg-[#080D1B] border border-white/12 rounded-lg focus:border-[#477BFF]"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="speaker-filter" className="text-xs font-medium text-[#A6B1C5] whitespace-nowrap">
                Speaker
              </label>
              <select
                id="speaker-filter"
                value={speakerFilter}
                onChange={(e) => setSpeakerFilter(e.target.value)}
                className="px-3 py-2 text-xs font-medium text-white bg-[#080D1B] border border-white/12 rounded-lg"
              >
                <option value="all">All speakers ({speakers.length})</option>
                {speakers.map((sp) => (
                  <option key={sp.id} value={sp.speakerKey}>
                    {getSpeakerDisplayTitle(sp, sp.speakerKey)}
                  </option>
                ))}
              </select>

              {(search || speakerFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setSpeakerFilter('all');
                  }}
                  className="p-2 text-[#A6B1C5] hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
                  aria-label="Reset transcript filters"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#A6B1C5]">
              {segments.length === 0
                ? 'No transcript segments available yet.'
                : 'No segments match the current search or speaker filter.'}
            </div>
          ) : (
            <ol className="divide-y divide-white/6">
              {filtered.map((seg, idx) => {
                const speaker = speakerMap.get(seg.speakerKey);
                const speakerHeading = getSpeakerDisplayTitle(speaker, seg.speakerKey);
                const color = getSpeakerColor(seg.speakerKey);
                const isEditing = editingSegId === seg.id;
                const isActive = activeSegId === seg.id;

                return (
                  <motion.li
                    key={seg.id}
                    ref={(el) => {
                      segRefs.current[seg.id] = el;
                    }}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: Math.min(idx * 0.025, 0.2), ease: EASE_PREMIUM }}
                    className={`p-5 transition-colors ${
                      isActive ? 'bg-[#477BFF]/[0.11]' : 'hover:bg-white/[0.025]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => jumpToSegment(seg)}
                          className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold tabular-nums px-2 py-0.5 rounded-md border transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#477BFF] text-white border-[#477BFF]'
                              : 'bg-[#080D1B] text-[#20D5E8] border-white/12 hover:border-[#20D5E8]/60'
                          }`}
                          title="Jump to timestamp"
                        >
                          <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                          {seg.timestamp}
                        </button>

                        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-md border ${color.bg} ${color.border} ${color.text}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${color.dot}`} aria-hidden="true" />
                          {speakerHeading}
                        </span>

                        {seg.isEdited && (
                          <span className="text-[11px] text-[#8492AE] italic">(manually edited)</span>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <ConfidenceLabel level={seg.confidence} reason={seg.confidenceReason} />
                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => startEdit(seg)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#A6B1C5] hover:text-[#20D5E8] cursor-pointer"
                            aria-label={`Edit transcript segment at ${seg.timestamp}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                            Edit
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-3 mt-2">
                        <div className="flex items-center gap-2">
                          <label htmlFor={`seg-sp-${seg.id}`} className="text-xs font-medium text-[#A6B1C5]">
                            Assign speaker:
                          </label>
                          <select
                            id={`seg-sp-${seg.id}`}
                            value={editSpeakerKey}
                            onChange={(e) => setEditSpeakerKey(e.target.value)}
                            className="px-2.5 py-1 text-xs text-white border border-white/15 rounded-md bg-[#080D1B]"
                          >
                            {speakers.map((sp) => (
                              <option key={sp.id} value={sp.speakerKey}>
                                {getSpeakerDisplayTitle(sp, sp.speakerKey)}
                              </option>
                            ))}
                          </select>
                        </div>
                        <textarea
                          rows={3}
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          className="w-full px-3 py-2 text-sm text-white border border-white/15 rounded-lg bg-[#080D1B] focus:border-[#477BFF]"
                        />
                        <div className="flex items-center gap-2">
                          <RippleButton
                            type="button"
                            onClick={saveEdit}
                            disabled={saving}
                            className="px-3 py-1.5 text-xs font-semibold"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            Save correction
                          </RippleButton>
                          <button
                            type="button"
                            onClick={() => setEditingSegId(null)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#C7D2E5] bg-white/6 rounded-md hover:bg-white/12 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p
                        onClick={() => jumpToSegment(seg)}
                        className="text-[14.5px] leading-relaxed text-[#E2E8F0] max-w-4xl cursor-pointer"
                      >
                        {seg.text}
                      </p>
                    )}
                  </motion.li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
