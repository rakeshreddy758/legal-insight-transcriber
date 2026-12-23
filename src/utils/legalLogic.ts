import type {
  AudioFileRecord,
  CaseRecord,
  ConfidenceLevel,
  ContradictionRecord,
  EvidenceReferenceRecord,
  LegalEntityRecord,
  SpeakerRecord,
  TranscriptSegment,
} from '../types';

export const ALLOWED_AUDIO_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.ogg', '.webm', '.flac', '.aac'] as const;

export const ALLOWED_AUDIO_MIME_TYPES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/ogg',
  'audio/webm',
  'audio/flac',
  'audio/aac',
] as const;

export const MAX_UPLOAD_MB = 25;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

export interface UploadValidationResult {
  valid: boolean;
  error?: string;
}

export function validateAudioFileClient(file: { name: string; size: number; type: string }): UploadValidationResult {
  if (!file.name || file.name.trim().length === 0) {
    return { valid: false, error: 'Please select a valid audio file.' };
  }
  const lowerName = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_AUDIO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const hasAllowedMime =
    file.type.length === 0 ||
    ALLOWED_AUDIO_MIME_TYPES.includes(file.type.toLowerCase() as (typeof ALLOWED_AUDIO_MIME_TYPES)[number]) ||
    file.type.toLowerCase().startsWith('audio/');

  if (!hasAllowedExt && !hasAllowedMime) {
    return {
      valid: false,
      error: `Unsupported file format. Accepted formats: ${ALLOWED_AUDIO_EXTENSIONS.join(', ').toUpperCase()}.`,
    };
  }
  if (!hasAllowedExt) {
    return {
      valid: false,
      error: `File extension must be one of: ${ALLOWED_AUDIO_EXTENSIONS.join(', ').toUpperCase()}.`,
    };
  }
  if (file.size <= 0) {
    return { valid: false, error: 'The selected file is empty (0 bytes).' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      error: `File size (${formatFileSize(file.size)}) exceeds the ${MAX_UPLOAD_MB} MB limit for direct inline processing. Split long recordings into chunks under ${MAX_UPLOAD_MB} MB.`,
    };
  }
  return { valid: true };
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '00:00:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export function parseTimestampToSeconds(timestamp: string): number {
  const cleaned = timestamp.trim();
  const parts = cleaned.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 1) return parts[0];
  return 0;
}

export function getSpeakerDisplayTitle(speaker: SpeakerRecord | undefined, fallbackKey: string): string {
  if (!speaker) return fallbackKey;
  const base = speaker.displayName.trim() || speaker.label;
  if (speaker.assignedRole && speaker.assignedRole !== 'Unknown') {
    return `${base} – ${speaker.assignedRole}`;
  }
  return `${base} (Role unknown)`;
}

export function filterTranscriptSegments(
  segments: TranscriptSegment[],
  searchQuery: string,
  speakerKeyFilter: string
): TranscriptSegment[] {
  const q = searchQuery.trim().toLowerCase();
  return segments.filter((seg) => {
    if (speakerKeyFilter !== 'all' && seg.speakerKey !== speakerKeyFilter) {
      return false;
    }
    if (!q) return true;
    return (
      seg.text.toLowerCase().includes(q) ||
      seg.timestamp.toLowerCase().includes(q) ||
      seg.speakerKey.toLowerCase().includes(q)
    );
  });
}

export function countConfidenceLevels(items: { confidence: ConfidenceLevel }[]): Record<ConfidenceLevel, number> {
  return items.reduce<Record<ConfidenceLevel, number>>(
    (acc, item) => {
      acc[item.confidence] = (acc[item.confidence] || 0) + 1;
      return acc;
    },
    { High: 0, Medium: 0, Low: 0 }
  );
}

export function getConfidenceStyle(level: ConfidenceLevel): {
  text: string;
  label: string;
  dot: string;
  surface: string;
} {
  if (level === 'High') {
    return {
      text: 'text-teal-800',
      label: 'High confidence',
      dot: 'bg-teal-700',
      surface: 'bg-teal-50/70 border-teal-200',
    };
  }
  if (level === 'Medium') {
    return {
      text: 'text-amber-800',
      label: 'Medium confidence',
      dot: 'bg-amber-600',
      surface: 'bg-amber-50/70 border-amber-200',
    };
  }
  return {
    text: 'text-red-800',
    label: 'Low confidence',
    dot: 'bg-red-700',
    surface: 'bg-red-50/70 border-red-200',
  };
}

export function formatShortDate(iso: string): string {
  if (!iso) return 'Not specified';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function buildTranscriptPlainText(
  caseRecord: CaseRecord,
  segments: TranscriptSegment[],
  speakers: SpeakerRecord[]
): string {
  const speakerMap = new Map(speakers.map((s) => [s.speakerKey, s]));
  const header = [
    `LEGAL INSIGHT TRANSCRIBER — TRANSCRIPT EXPORT`,
    `Case: ${caseRecord.title} (${caseRecord.caseNumber})`,
    `Court: ${caseRecord.courtName || 'Not specified'}`,
    `Hearing Date: ${caseRecord.hearingDate || 'Not specified'}`,
    `Notice: AI-assisted legal review transcript. Verify against original audio before official use.`,
    caseRecord.isDemo ? `Data Type: SYNTHETIC DEMO DATA` : `Data Type: Uploaded Recording Analysis`,
    `----------------------------------------------------------------`,
    ``,
  ];
  const lines = segments.map((seg) => {
    const sp = speakerMap.get(seg.speakerKey);
    const label = getSpeakerDisplayTitle(sp, seg.speakerKey);
    return `${seg.timestamp} - ${label}:\n${seg.text}\n`;
  });
  return [...header, ...lines].join('\n');
}

export function computeDashboardCounts(params: {
  cases: CaseRecord[];
  audioFiles: AudioFileRecord[];
  speakers: SpeakerRecord[];
  entities: LegalEntityRecord[];
  evidence: EvidenceReferenceRecord[];
  contradictions: ContradictionRecord[];
}) {
  return {
    totalCases: params.cases.length,
    totalRecordings: params.audioFiles.length,
    completedTranscriptions: params.cases.filter((c) => c.status === 'Completed').length,
    processingRecordings: params.cases.filter((c) => c.status === 'Processing' || c.status === 'Pending').length,
    totalSpeakers: params.speakers.length,
    totalEntities: params.entities.length,
    totalEvidence: params.evidence.length,
    totalContradictions: params.contradictions.length,
  };
}
