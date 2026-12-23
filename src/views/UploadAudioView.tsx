import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  UploadCloud,
  FileAudio,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Volume2,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import type { NavSection, ProcessingJobRecord, ServiceStatus } from '../types';
import {
  ALLOWED_AUDIO_EXTENSIONS,
  MAX_UPLOAD_MB,
  formatDuration,
  formatFileSize,
  validateAudioFileClient,
} from '../utils/legalLogic';
import { AudioWaveformBars, EASE_PREMIUM, RippleButton } from '../components/MotionPrimitives';

interface UploadAudioViewProps {
  serviceStatus: ServiceStatus | null;
  onCaseCreatedAndReady: (caseId: string, navigateTo?: NavSection) => void;
  onRefreshDashboard: () => void;
}

export function UploadAudioView({
  serviceStatus,
  onCaseCreatedAndReady,
  onRefreshDashboard,
}: UploadAudioViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [durationSeconds, setDurationSeconds] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [courtName, setCourtName] = useState('');
  const [hearingDate, setHearingDate] = useState(new Date().toISOString().slice(0, 10));

  const [validationError, setValidationError] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploading, setIsUploading] = useState(false);
  const [isGeneratingSample, setIsGeneratingSample] = useState(false);
  const [activeJob, setActiveJob] = useState<ProcessingJobRecord | null>(null);
  const [uploadedCaseId, setUploadedCaseId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!activeJob || activeJob.status === 'completed' || activeJob.status === 'failed') {
      return;
    }
    const timer = window.setInterval(async () => {
      try {
        const updated = await api.getJob(activeJob.id);
        setActiveJob(updated);
        if (updated.status === 'completed' || updated.status === 'failed') {
          window.clearInterval(timer);
          onRefreshDashboard();
        }
      } catch {
        // Keep polling briefly
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [activeJob, onRefreshDashboard]);

  const assignFile = (file: File) => {
    setValidationError('');
    const result = validateAudioFileClient({ name: file.name, size: file.size, type: file.type });
    if (!result.valid) {
      setValidationError(result.error || 'Invalid audio file.');
      setSelectedFile(null);
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setDurationSeconds(0);
    setCurrentTime(0);
    setIsPlaying(false);
    if (!title.trim()) {
      const cleaned = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setTitle(cleaned.length >= 3 ? cleaned : '');
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) assignFile(file);
  };

  const clearSelectedFile = () => {
    setSelectedFile(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setDurationSeconds(0);
    setCurrentTime(0);
    setIsPlaying(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setValidationError('');
    if (!selectedFile) {
      setValidationError('Please select or drop an audio recording to upload.');
      return;
    }
    const fileCheck = validateAudioFileClient({
      name: selectedFile.name,
      size: selectedFile.size,
      type: selectedFile.type,
    });
    if (!fileCheck.valid) {
      setValidationError(fileCheck.error || 'Invalid audio file.');
      return;
    }
    if (title.trim().length < 3) {
      setValidationError('Please enter a case title (at least 3 characters).');
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);
    setActiveJob(null);

    try {
      const formData = new FormData();
      formData.append('audio', selectedFile);
      formData.append('title', title.trim());
      formData.append('description', description.trim());
      formData.append('courtName', courtName.trim());
      formData.append('hearingDate', hearingDate);
      formData.append('durationSeconds', String(Math.round(durationSeconds || 0)));

      const uploaded = await api.uploadAudio(formData, (pct) => setUploadProgress(pct));
      setUploadedCaseId(uploaded.case.id);
      setUploadProgress(100);
      onRefreshDashboard();

      const job = await api.startProcessing(uploaded.case.id);
      setActiveJob(job);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Upload or processing failed.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleGenerateSyntheticSample = async () => {
    setValidationError('');
    setIsGeneratingSample(true);
    setActiveJob(null);
    try {
      const res = await api.generateSampleAudio();
      setUploadedCaseId(res.case.id);
      setTitle(res.case.title);
      setDescription(res.case.description);
      onRefreshDashboard();
      const job = await api.startProcessing(res.case.id);
      setActiveJob(job);
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Unable to generate synthetic sample audio.');
    } finally {
      setIsGeneratingSample(false);
    }
  };

  const progressRatio = durationSeconds > 0 ? Math.min(1, currentTime / durationSeconds) : 0;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Upload Courtroom Audio</h1>
        <p className="text-sm text-[#A6B1C5] mt-1">
          Drop a recording to trigger speech recognition, speaker separation, entity extraction, evidence indexing, contradiction detection, and legal insights.
        </p>
      </div>

      {serviceStatus && !serviceStatus.geminiConfigured && (
        <div className="bg-amber-500/10 border border-amber-400/30 rounded-xl p-4 flex items-start gap-3 text-amber-200">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" aria-hidden="true" />
          <div className="text-xs leading-relaxed">
            <strong className="font-semibold text-white">Gemini API not configured:</strong> Live transcription requires <code className="font-mono">GEMINI_API_KEY</code> in <strong>Settings &gt; Secrets</strong>. Existing demo cases remain fully browsable.
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="gradient-border-card rounded-2xl p-6 space-y-6" noValidate>
        {/* Dashed Gradient Drag-and-Drop Zone */}
        <motion.div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          animate={{ scale: isDragging ? 1.012 : 1 }}
          transition={{ duration: 0.2, ease: EASE_PREMIUM }}
          className={`rounded-2xl p-8 text-center transition-all ${
            isDragging ? 'upload-dashed-gradient-active' : 'upload-dashed-gradient'
          }`}
        >
          <input
            ref={fileInputRef}
            id="audio-file-input"
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm,.flac,.aac"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) assignFile(f);
            }}
          />

          {!selectedFile ? (
            <div className="space-y-4">
              <motion.div
                className="w-14 h-14 mx-auto rounded-2xl bg-[#477BFF]/15 border border-[#477BFF]/35 flex items-center justify-center shadow-[0_0_28px_-4px_rgba(71,123,255,0.65)]"
                animate={{ y: isDragging ? -6 : [0, -4, 0] }}
                transition={{ duration: isDragging ? 0.2 : 3.4, repeat: isDragging ? 0 : Infinity, ease: 'easeInOut' }}
              >
                <UploadCloud className="w-7 h-7 text-[#20D5E8]" aria-hidden="true" />
              </motion.div>
              <div>
                <p className="text-base font-semibold text-white">
                  {isDragging ? 'Release to attach recording' : 'Drag and drop courtroom audio here'}
                </p>
                <p className="text-xs text-[#A6B1C5] mt-1">
                  Supported: {ALLOWED_AUDIO_EXTENSIONS.join(', ').toUpperCase()} · Max {MAX_UPLOAD_MB} MB per file in live preview
                </p>
              </div>
              <RippleButton
                type="button"
                variant="secondary"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 text-xs font-semibold"
              >
                Browse audio files
              </RippleButton>
            </div>
          ) : (
            <div className="space-y-4 text-left max-w-2xl mx-auto">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-[#20D5E8]/15 border border-[#20D5E8]/35 flex items-center justify-center shrink-0">
                    <FileAudio className="w-5 h-5 text-[#20D5E8]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{selectedFile.name}</p>
                    <p className="text-xs text-[#A6B1C5] font-mono tabular-nums mt-0.5">
                      {formatFileSize(selectedFile.size)}
                      {durationSeconds > 0 ? ` · ${formatDuration(durationSeconds)}` : ''}
                      {selectedFile.type ? ` · ${selectedFile.type}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearSelectedFile}
                  className="p-2 text-[#A6B1C5] hover:text-rose-300 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                  aria-label="Remove selected audio file"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Interactive Decoded Audio Waveform Preview */}
              <div className="bg-[#080D1B]/80 border border-white/10 rounded-xl p-4 space-y-3">
                <AudioWaveformBars
                  audioFile={selectedFile}
                  progress={progressRatio}
                  playing={isPlaying}
                  height={58}
                  onSeekRatio={(ratio) => {
                    if (audioRef.current && durationSeconds > 0) {
                      audioRef.current.currentTime = ratio * durationSeconds;
                    }
                  }}
                />
                {previewUrl && (
                  <audio
                    ref={audioRef}
                    controls
                    src={previewUrl}
                    className="w-full h-9"
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onEnded={() => setIsPlaying(false)}
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                    onLoadedMetadata={(e) => {
                      const dur = e.currentTarget.duration;
                      if (Number.isFinite(dur) && dur > 0) setDurationSeconds(dur);
                    }}
                  >
                    Audio preview is not supported in this browser.
                  </audio>
                )}
              </div>
            </div>
          )}
        </motion.div>

        {/* Case Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="case-title" className="block text-xs font-semibold text-[#A6B1C5] mb-1.5">
              Case title <span className="text-rose-400">*</span>
            </label>
            <input
              id="case-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Harborview Supply v. Westgate Cold Storage"
              className="w-full px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 border border-white/15 rounded-lg bg-[#080D1B] focus:border-[#477BFF]"
            />
          </div>

          <div>
            <label htmlFor="court-name" className="block text-xs font-semibold text-[#A6B1C5] mb-1.5">
              Court or tribunal name
            </label>
            <input
              id="court-name"
              type="text"
              value={courtName}
              onChange={(e) => setCourtName(e.target.value)}
              placeholder="e.g. Commercial Division, District Court"
              className="w-full px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 border border-white/15 rounded-lg bg-[#080D1B] focus:border-[#477BFF]"
            />
          </div>

          <div>
            <label htmlFor="hearing-date" className="block text-xs font-semibold text-[#A6B1C5] mb-1.5">
              Hearing date
            </label>
            <input
              id="hearing-date"
              type="date"
              value={hearingDate}
              onChange={(e) => setHearingDate(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm text-white border border-white/15 rounded-lg bg-[#080D1B] font-mono focus:border-[#477BFF]"
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="case-description" className="block text-xs font-semibold text-[#A6B1C5] mb-1.5">
              Case description & review context
            </label>
            <textarea
              id="case-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional summary of the dispute, disputed exhibits, or questions to focus human review on."
              className="w-full px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 border border-white/15 rounded-lg bg-[#080D1B] focus:border-[#477BFF] resize-y"
            />
          </div>
        </div>

        {validationError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 text-sm text-rose-200 bg-rose-500/12 border border-rose-500/35 rounded-xl px-4 py-3"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        )}

        {isUploading && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-white">
              <span>Uploading audio file...</span>
              <span className="font-mono tabular-nums text-[#20D5E8]">{uploadProgress}%</span>
            </div>
            <div className="h-2 bg-[#080D1B] rounded-full overflow-hidden">
              <motion.div
                className="h-full cta-gradient"
                animate={{ width: `${uploadProgress}%` }}
                transition={{ duration: 0.2 }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-white/10">
          <p className="text-[11.5px] text-[#8492AE]">
            Confidentiality notice: use only authorized or synthetic demonstration recordings.
          </p>
          <RippleButton
            type="submit"
            disabled={isUploading || isGeneratingSample}
            className="px-5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0"
          >
            {isUploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Uploading...
              </>
            ) : (
              <>Start Analysis</>
            )}
          </RippleButton>
        </div>
      </form>

      {/* Synthetic Sample Audio Generator */}
      <div className="ai-accent-panel rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-white">Need a fictional test recording?</h2>
          <p className="text-xs text-[#A6B1C5] leading-relaxed max-w-xl">
            Synthesize a short multi-speaker courtroom WAV recording via Gemini speech synthesis and immediately transcribe and analyze it through the real pipeline.
          </p>
        </div>
        <RippleButton
          type="button"
          variant="secondary"
          onClick={handleGenerateSyntheticSample}
          disabled={isGeneratingSample || isUploading || (serviceStatus !== null && !serviceStatus.geminiConfigured)}
          className="px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
        >
          {isGeneratingSample ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              Synthesizing...
            </>
          ) : (
            <>
              <Volume2 className="w-3.5 h-3.5 text-[#20D5E8]" aria-hidden="true" />
              Generate & Analyze Sample
            </>
          )}
        </RippleButton>
      </div>

      {/* Glowing AI Pipeline Progress Card */}
      {activeJob && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="gradient-border-card rounded-2xl p-6 space-y-4 shadow-[0_0_40px_-16px_rgba(71,123,255,0.45)]"
          aria-live="polite"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">Asynchronous Processing Pipeline</h2>
              <p className="text-xs text-[#A6B1C5] mt-0.5">{activeJob.currentStep}</p>
            </div>
            <span className="font-mono text-sm font-semibold text-[#20D5E8] tabular-nums">
              {activeJob.progress}%
            </span>
          </div>

          <div className="h-2 bg-[#080D1B] rounded-full overflow-hidden">
            <motion.div
              className="h-full rounded-full"
              style={{
                background:
                  activeJob.status === 'failed'
                    ? '#F43F5E'
                    : activeJob.status === 'completed'
                    ? 'linear-gradient(90deg, #14B8A6, #20D5E8)'
                    : 'linear-gradient(90deg, #477BFF, #8B5CF6, #20D5E8)',
              }}
              animate={{ width: `${activeJob.progress}%` }}
              transition={{ duration: 0.4 }}
            />
          </div>

          <ul className="divide-y divide-white/8">
            {activeJob.steps.map((step) => (
              <li key={step.key} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <span className="flex items-center gap-2.5 text-white font-medium">
                  {step.status === 'completed' ? (
                    <CheckCircle2 className="w-4 h-4 text-teal-300 shrink-0" aria-hidden="true" />
                  ) : step.status === 'running' ? (
                    <Loader2 className="w-4 h-4 text-[#20D5E8] animate-spin shrink-0" aria-hidden="true" />
                  ) : step.status === 'failed' ? (
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <span className="w-4 h-4 rounded-full border border-white/25 shrink-0" aria-hidden="true" />
                  )}
                  {step.label}
                </span>
                <span className="text-[#A6B1C5] text-right">{step.detail || step.status}</span>
              </li>
            ))}
          </ul>

          {activeJob.errorMessage && (
            <div className="text-xs text-rose-200 bg-rose-500/12 border border-rose-500/30 rounded-lg px-3.5 py-2.5">
              {activeJob.errorMessage}
            </div>
          )}

          {activeJob.status === 'completed' && uploadedCaseId && (
            <div className="pt-2 flex flex-wrap gap-3">
              <RippleButton
                onClick={() => onCaseCreatedAndReady(uploadedCaseId, 'transcriptions')}
                className="px-4 py-2 text-xs font-semibold"
              >
                Open Transcript
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </RippleButton>
              <RippleButton
                variant="secondary"
                onClick={() => onCaseCreatedAndReady(uploadedCaseId, 'insights')}
                className="px-4 py-2 text-xs font-semibold"
              >
                View Legal Insights
              </RippleButton>
            </div>
          )}
        </motion.section>
      )}
    </div>
  );
}
