export type NavSection =
  | 'dashboard'
  | 'upload'
  | 'transcriptions'
  | 'speakers'
  | 'insights'
  | 'evidence'
  | 'contradictions'
  | 'reports'
  | 'settings';

export type ConfidenceLevel = 'High' | 'Medium' | 'Low';

export type UserRole = 'Admin' | 'Legal Analyst' | 'Reviewer';

export type CaseStatus = 'Pending' | 'Processing' | 'Completed' | 'Failed';

export type EntityCategory =
  | 'Person'
  | 'Organization'
  | 'Court'
  | 'Date'
  | 'Location'
  | 'Case Reference'
  | 'Legal Section'
  | 'Document Reference'
  | 'Financial Amount';

export type EvidenceCategory =
  | 'Document'
  | 'Agreement'
  | 'Contract'
  | 'Witness Statement'
  | 'Photograph'
  | 'Audio/Video Recording'
  | 'Physical Evidence'
  | 'Other';

export type ContradictionDistinction =
  | 'Potential Contradiction'
  | 'Difference in Perspective'
  | 'Missing Context'
  | 'Unresolved Factual Question';

export type ReviewStatus = 'Unreviewed' | 'Verified' | 'Flagged' | 'Rejected';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface CaseRecord {
  id: string;
  caseNumber: string;
  title: string;
  description: string;
  courtName: string;
  hearingDate: string;
  status: CaseStatus;
  isDemo: boolean;
  ownerId: string | null;
  createdAt: string;
  updatedAt: string;
  audioFileId?: string;
}

export interface AudioFileRecord {
  id: string;
  caseId: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  durationSeconds: number;
  storageKey: string;
  sampleRate?: string;
  channels?: number;
  uploadedAt: string;
  hasPlayableFile: boolean;
}

export interface SpeakerRecord {
  id: string;
  caseId: string;
  speakerKey: string; // e.g. "SPEAKER_1"
  label: string; // e.g. "Speaker 1"
  assignedRole: string; // Defaults to "Unknown" until manually assigned
  displayName: string; // Optional manual name override
  notes: string;
  segmentCount: number;
  totalDurationSeconds: number;
  manuallyVerified: boolean;
}

export interface TranscriptSegment {
  id: string;
  caseId: string;
  transcriptionId: string;
  speakerId: string;
  speakerKey: string;
  startSeconds: number;
  endSeconds: number;
  timestamp: string; // "HH:MM:SS"
  text: string;
  confidence: ConfidenceLevel;
  confidenceReason: string;
  isEdited?: boolean;
}

export interface TranscriptionRecord {
  id: string;
  caseId: string;
  audioFileId: string;
  rawTranscript: string;
  provider: string;
  language: string;
  wordCount: number;
  durationSeconds: number;
  createdAt: string;
}

export interface LegalEntityRecord {
  id: string;
  caseId: string;
  category: EntityCategory;
  name: string;
  contextNote: string;
  quote: string;
  timestamp: string;
  speakerLabel: string;
  confidence: ConfidenceLevel;
  confidenceReason: string;
  reviewStatus: ReviewStatus;
}

export interface EvidenceReferenceRecord {
  id: string;
  caseId: string;
  title: string;
  description: string;
  category: EvidenceCategory;
  mentionedBy: string;
  timestamp: string;
  supportingText: string;
  confidence: ConfidenceLevel;
  confidenceReason: string;
  reviewStatus: ReviewStatus;
  reviewNote?: string;
}

export interface ContradictionRecord {
  id: string;
  caseId: string;
  title: string;
  firstStatement: string;
  firstSpeaker: string;
  firstTimestamp: string;
  secondStatement: string;
  secondSpeaker: string;
  secondTimestamp: string;
  explanation: string;
  distinctionType: ContradictionDistinction;
  confidence: ConfidenceLevel;
  confidenceReason: string;
  reviewStatus: ReviewStatus;
  reviewNote?: string;
}

export interface InsightItem {
  id: string;
  text: string;
  quote?: string;
  timestamp?: string;
  confidence: ConfidenceLevel;
  confidenceReason: string;
}

export interface LegalInsightsRecord {
  id: string;
  caseId: string;
  executiveSummary: string;
  caseOverview: string;
  importantStatements: InsightItem[];
  keyParticipants: { label: string; roleNote: string; evidenceTimestamp: string }[];
  importantDates: { dateText: string; context: string; timestamp: string }[];
  unansweredQuestions: InsightItem[];
  potentialReviewConcerns: InsightItem[];
  suggestedHumanReviewAreas: string[];
  modelUsed: string;
  generatedAt: string;
  limitationsNote: string;
}

export interface ProcessingStep {
  key: string;
  label: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  detail?: string;
}

export interface ProcessingJobRecord {
  id: string;
  caseId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  currentStep: string;
  steps: ProcessingStep[];
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReportRecord {
  id: string;
  caseId: string;
  caseTitle: string;
  caseNumber: string;
  generatedBy: string;
  generatedAt: string;
  format: 'PDF';
  pageCount: number;
  sizeBytes: number;
  includesTranscript: boolean;
  isDemo: boolean;
}

export interface ReviewNoteRecord {
  id: string;
  caseId: string;
  targetType: 'case' | 'transcript' | 'entity' | 'evidence' | 'contradiction' | 'insight';
  targetId?: string;
  authorName: string;
  authorRole: string;
  content: string;
  createdAt: string;
}

export interface DashboardSummary {
  totalCases: number;
  totalRecordings: number;
  completedTranscriptions: number;
  processingRecordings: number;
  totalSpeakers: number;
  totalEntities: number;
  totalEvidence: number;
  totalContradictions: number;
  totalReports: number;
  hasDemoData: boolean;
  activitySeries: { label: string; recordings: number; segments: number; findings: number }[];
  entityDistribution: { category: string; count: number }[];
  confidenceBreakdown: { level: ConfidenceLevel; count: number }[];
  recentCases: CaseRecord[];
  recentJobs: ProcessingJobRecord[];
  recentReports: ReportRecord[];
}

export interface CaseDetailPayload {
  case: CaseRecord;
  audioFile: AudioFileRecord | null;
  transcription: TranscriptionRecord | null;
  segments: TranscriptSegment[];
  speakers: SpeakerRecord[];
  entities: LegalEntityRecord[];
  evidence: EvidenceReferenceRecord[];
  contradictions: ContradictionRecord[];
  insights: LegalInsightsRecord | null;
  reviewNotes: ReviewNoteRecord[];
  reports: ReportRecord[];
  latestJob: ProcessingJobRecord | null;
}

export interface AuthState {
  token: string | null;
  user: User | null;
  needsAdminSetup: boolean;
}

export interface ServiceStatus {
  geminiConfigured: boolean;
  runtimeEngine: string;
  transcriptionModel: string;
  analysisModel: string;
  ttsDemoModel: string;
  maxUploadMb: number;
  pythonBackendPath: string;
  limitations: string[];
}
