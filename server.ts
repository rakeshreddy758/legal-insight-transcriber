import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import {
  REPORTS_DIR,
  UPLOAD_DIR,
  createSession,
  getDb,
  getSession,
  hasAdminUser,
  hashPassword,
  resolveSafePath,
  revokeSession,
  saveDb,
  toPublicUser,
  verifyPassword,
} from './server/db';
import {
  ANALYSIS_MODEL,
  TRANSCRIPTION_MODEL,
  TTS_DEMO_MODEL,
  analyzeLegalTranscriptWithGemini,
  generateSyntheticSampleAudio,
  isGeminiConfigured,
  structureDiarizationWithGemini,
  transcribeAudioWithGemini,
} from './server/gemini';
import { generateCasePdfReport } from './server/pdf';
import type {
  CaseDetailPayload,
  DashboardSummary,
  ProcessingJobRecord,
  ProcessingStep,
  ReviewStatus,
  SpeakerRecord,
  TranscriptSegment,
  User,
  UserRole,
} from './src/types';
import {
  ALLOWED_AUDIO_EXTENSIONS,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_MB,
  computeDashboardCounts,
  countConfidenceLevels,
  formatDuration,
} from './src/utils/legalLogic';

const PORT = Number(process.env.PORT) || 3000;

interface AuthedRequest extends Request {
  authUser?: User;
  authToken?: string;
  isDemoSession?: boolean;
}

function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim() || undefined;
}

function attachAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  const session = getSession(token);
  if (session) {
    req.authUser = session.user;
    req.authToken = token;
    req.isDemoSession = session.isDemoSession;
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.authUser) {
    res.status(401).json({
      error: 'Authentication required. Please sign in or start a Demo Reviewer session.',
    });
    return;
  }
  next();
}

function getCaseDetail(caseId: string): CaseDetailPayload | null {
  const db = getDb();
  const caseRec = db.cases.find((c) => c.id === caseId);
  if (!caseRec) return null;

  const audioFile = db.audioFiles.find((a) => a.caseId === caseId) || null;
  const transcription = db.transcriptions.find((t) => t.caseId === caseId) || null;
  const segments = db.transcriptSegments
    .filter((s) => s.caseId === caseId)
    .sort((a, b) => a.startSeconds - b.startSeconds);
  const speakers = db.speakers.filter((s) => s.caseId === caseId);
  const entities = db.legalEntities.filter((e) => e.caseId === caseId);
  const evidence = db.evidenceReferences.filter((e) => e.caseId === caseId);
  const contradictions = db.contradictions.filter((c) => c.caseId === caseId);
  const insights = db.legalInsights.find((i) => i.caseId === caseId) || null;
  const reviewNotes = db.reviewNotes
    .filter((n) => n.caseId === caseId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const reports = db.reports
    .filter((r) => r.caseId === caseId)
    .sort((a, b) => b.generatedAt.localeCompare(a.generatedAt));
  const jobs = db.processingJobs
    .filter((j) => j.caseId === caseId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    case: caseRec,
    audioFile,
    transcription,
    segments,
    speakers,
    entities,
    evidence,
    contradictions,
    insights,
    reviewNotes,
    reports,
    latestJob: jobs[0] || null,
  };
}

function canModifyCase(req: AuthedRequest, caseId: string): { allowed: boolean; status: number; error?: string } {
  const db = getDb();
  const caseRec = db.cases.find((c) => c.id === caseId);
  if (!caseRec) return { allowed: false, status: 404, error: 'Case not found.' };
  if (caseRec.isDemo) {
    // Allow authenticated or demo reviewers to annotate/edit synthetic demo records
    return { allowed: true, status: 200 };
  }
  if (!req.authUser) {
    return { allowed: false, status: 401, error: 'Sign in required to modify uploaded cases.' };
  }
  if (req.authUser.role === 'Admin' || caseRec.ownerId === req.authUser.id || (req.isDemoSession && caseRec.ownerId === 'demo-reviewer')) {
    return { allowed: true, status: 200 };
  }
  return { allowed: false, status: 403, error: 'You do not have permission to modify this case.' };
}

// --- Multer Upload Config ---
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isExtOk = (ALLOWED_AUDIO_EXTENSIONS as readonly string[]).includes(ext);
    const isMimeOk = (file.mimetype || '').toLowerCase().startsWith('audio/') || file.mimetype === 'application/octet-stream';
    if (!isExtOk || !isMimeOk) {
      cb(new Error(`Unsupported audio file. Accepted extensions: ${ALLOWED_AUDIO_EXTENSIONS.join(', ').toUpperCase()}`));
      return;
    }
    cb(null, true);
  },
});

// --- Asynchronous Multi-Stage Processing Pipeline ---
function createInitialSteps(): ProcessingStep[] {
  return [
    { key: 'upload', label: 'Audio validated & stored', status: 'completed' },
    { key: 'asr', label: 'Speech recognition (Gemini)', status: 'pending' },
    { key: 'diarization', label: 'Speaker diarization structuring', status: 'pending' },
    { key: 'entities', label: 'Legal entity & evidence extraction', status: 'pending' },
    { key: 'contradictions', label: 'Contradiction detection', status: 'pending' },
    { key: 'insights', label: 'AI legal insights synthesis', status: 'pending' },
  ];
}

function updateJob(
  jobId: string,
  updater: (job: ProcessingJobRecord) => void
): void {
  const db = getDb();
  const job = db.processingJobs.find((j) => j.id === jobId);
  if (!job) return;
  updater(job);
  job.updatedAt = new Date().toISOString();
  saveDb();
}

function setStepStatus(job: ProcessingJobRecord, key: string, status: ProcessingStep['status'], detail?: string) {
  const step = job.steps.find((s) => s.key === key);
  if (step) {
    step.status = status;
    if (detail !== undefined) step.detail = detail;
  }
}

async function runAsyncProcessingPipeline(caseId: string, jobId: string): Promise<void> {
  const db = getDb();
  const caseRec = db.cases.find((c) => c.id === caseId);
  const audioRec = db.audioFiles.find((a) => a.caseId === caseId);
  if (!caseRec || !audioRec) {
    updateJob(jobId, (job) => {
      job.status = 'failed';
      job.errorMessage = 'Case or audio file record is missing.';
    });
    return;
  }

  try {
    // Stage 1: Verify Gemini configuration & file existence
    if (!isGeminiConfigured()) {
      throw new Error(
        'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to transcribe uploaded audio.'
      );
    }

    const filePath = resolveSafePath(UPLOAD_DIR, audioRec.storageKey);
    if (!fs.existsSync(filePath)) {
      throw new Error('Uploaded audio file could not be located on server storage.');
    }
    const audioBuffer = fs.readFileSync(filePath);

    // Stage 2: Speech Recognition
    updateJob(jobId, (job) => {
      job.status = 'processing';
      job.progress = 20;
      job.currentStep = 'Running speech-to-text transcription...';
      setStepStatus(job, 'asr', 'running', `Using ${TRANSCRIPTION_MODEL}`);
    });

    const { rawTranscript } = await transcribeAudioWithGemini({
      audioBuffer,
      mimeType: audioRec.mimeType,
      filename: audioRec.originalName,
    });

    const wordCount = rawTranscript.split(/\s+/).filter(Boolean).length;
    const estDuration = Math.max(audioRec.durationSeconds || 0, Math.round((wordCount / 130) * 60));

    updateJob(jobId, (job) => {
      job.progress = 42;
      job.currentStep = 'Structuring speaker turns & timestamps...';
      setStepStatus(job, 'asr', 'completed', `${wordCount} words transcribed`);
      setStepStatus(job, 'diarization', 'running');
    });

    // Stage 3: Speaker Diarization Structuring
    const diarized = await structureDiarizationWithGemini({
      rawTranscript,
      estimatedDurationSeconds: estDuration,
    });

    // Replace previous transcription/segments/speakers for this case
    const transcriptionId = `tr-${crypto.randomUUID().slice(0, 8)}`;
    db.transcriptions = db.transcriptions.filter((t) => t.caseId !== caseId);
    db.transcriptSegments = db.transcriptSegments.filter((s) => s.caseId !== caseId);
    db.speakers = db.speakers.filter((s) => s.caseId !== caseId);

    const maxEnd = diarized.segments.reduce((m, s) => Math.max(m, s.endSeconds || 0), estDuration);
    audioRec.durationSeconds = Math.max(audioRec.durationSeconds || 0, Math.round(maxEnd));

    db.transcriptions.push({
      id: transcriptionId,
      caseId,
      audioFileId: audioRec.id,
      rawTranscript,
      provider: `Gemini (${TRANSCRIPTION_MODEL})`,
      language: diarized.language || 'en-US',
      wordCount,
      durationSeconds: audioRec.durationSeconds,
      createdAt: new Date().toISOString(),
    });

    const speakerMap = new Map<string, SpeakerRecord>();
    const createdSegments: TranscriptSegment[] = [];

    for (const seg of diarized.segments) {
      const spKey = seg.speakerKey.trim() || 'SPEAKER_1';
      let speaker = speakerMap.get(spKey);
      if (!speaker) {
        speaker = {
          id: `sp-${crypto.randomUUID().slice(0, 8)}`,
          caseId,
          speakerKey: spKey,
          label: seg.speakerLabel || spKey.replace('_', ' '),
          assignedRole: 'Unknown', // Responsible AI: never infer legal role automatically
          displayName: '',
          notes: 'Auto-separated turn cluster. Assign role manually after listening to audio.',
          segmentCount: 0,
          totalDurationSeconds: 0,
          manuallyVerified: false,
        };
        speakerMap.set(spKey, speaker);
      }
      const segDur = Math.max(1, (seg.endSeconds || 0) - (seg.startSeconds || 0));
      speaker.segmentCount += 1;
      speaker.totalDurationSeconds += segDur;

      createdSegments.push({
        id: `seg-${crypto.randomUUID().slice(0, 8)}`,
        caseId,
        transcriptionId,
        speakerId: speaker.id,
        speakerKey: spKey,
        startSeconds: Math.max(0, Math.round(seg.startSeconds || 0)),
        endSeconds: Math.max(0, Math.round(seg.endSeconds || seg.startSeconds + 4)),
        timestamp: seg.timestamp || formatDuration(seg.startSeconds || 0),
        text: seg.text,
        confidence: seg.confidence || 'Medium',
        confidenceReason: seg.confidenceReason || 'Structured from verbatim speech-to-text output.',
      });
    }

    db.speakers.push(...speakerMap.values());
    db.transcriptSegments.push(...createdSegments);
    saveDb();

    updateJob(jobId, (job) => {
      job.progress = 64;
      job.currentStep = 'Extracting legal entities, evidence, contradictions & insights...';
      setStepStatus(job, 'diarization', 'completed', `${speakerMap.size} speakers · ${createdSegments.length} segments`);
      setStepStatus(job, 'entities', 'running');
      setStepStatus(job, 'contradictions', 'running');
      setStepStatus(job, 'insights', 'running');
    });

    // Stage 4–6: Legal Entity, Evidence, Contradiction & Insights Analysis
    const formattedTranscript = createdSegments
      .map((s) => `${s.timestamp} - ${speakerMap.get(s.speakerKey)?.label || s.speakerKey}: ${s.text}`)
      .join('\n');

    const analysis = await analyzeLegalTranscriptWithGemini({
      caseTitle: caseRec.title,
      caseDescription: caseRec.description,
      formattedTranscript,
    });

    db.legalEntities = db.legalEntities.filter((e) => e.caseId !== caseId);
    db.evidenceReferences = db.evidenceReferences.filter((e) => e.caseId !== caseId);
    db.contradictions = db.contradictions.filter((c) => c.caseId !== caseId);
    db.legalInsights = db.legalInsights.filter((i) => i.caseId !== caseId);

    for (const ent of analysis.entities) {
      db.legalEntities.push({
        id: `ent-${crypto.randomUUID().slice(0, 8)}`,
        caseId,
        ...ent,
        reviewStatus: 'Unreviewed',
      });
    }
    for (const ev of analysis.evidence) {
      db.evidenceReferences.push({
        id: `ev-${crypto.randomUUID().slice(0, 8)}`,
        caseId,
        ...ev,
        reviewStatus: 'Unreviewed',
      });
    }
    for (const con of analysis.contradictions) {
      db.contradictions.push({
        id: `con-${crypto.randomUUID().slice(0, 8)}`,
        caseId,
        ...con,
        reviewStatus: 'Unreviewed',
      });
    }

    db.legalInsights.push({
      id: `ins-${crypto.randomUUID().slice(0, 8)}`,
      caseId,
      executiveSummary: analysis.insights.executiveSummary || 'Not found in transcript.',
      caseOverview: analysis.insights.caseOverview || 'Not found in transcript.',
      importantStatements: analysis.insights.importantStatements.map((item) => ({
        id: `ist-${crypto.randomUUID().slice(0, 8)}`,
        ...item,
      })),
      keyParticipants: analysis.insights.keyParticipants || [],
      importantDates: analysis.insights.importantDates || [],
      unansweredQuestions: analysis.insights.unansweredQuestions.map((item) => ({
        id: `uq-${crypto.randomUUID().slice(0, 8)}`,
        ...item,
      })),
      potentialReviewConcerns: analysis.insights.potentialReviewConcerns.map((item) => ({
        id: `prc-${crypto.randomUUID().slice(0, 8)}`,
        ...item,
      })),
      suggestedHumanReviewAreas: analysis.insights.suggestedHumanReviewAreas || [],
      modelUsed: `Gemini (${ANALYSIS_MODEL})`,
      generatedAt: new Date().toISOString(),
      limitationsNote:
        'AI-assisted legal review generated from transcribed audio. Verify every quote, timestamp, speaker role, and factual detail against the original recording. Not legal advice.',
    });

    caseRec.status = 'Completed';
    caseRec.updatedAt = new Date().toISOString();
    saveDb();

    updateJob(jobId, (job) => {
      job.status = 'completed';
      job.progress = 100;
      job.currentStep = 'Completed';
      setStepStatus(job, 'entities', 'completed', `${analysis.entities.length} entities · ${analysis.evidence.length} evidence refs`);
      setStepStatus(job, 'contradictions', 'completed', `${analysis.contradictions.length} flagged for review`);
      setStepStatus(job, 'insights', 'completed', 'Summary & review checklist ready');
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected processing error occurred.';
    const dbRef = getDb();
    const targetCase = dbRef.cases.find((c) => c.id === caseId);
    if (targetCase) {
      targetCase.status = 'Failed';
      targetCase.updatedAt = new Date().toISOString();
    }
    updateJob(jobId, (job) => {
      job.status = 'failed';
      job.currentStep = 'Processing failed';
      job.errorMessage = message;
      for (const s of job.steps) {
        if (s.status === 'running') s.status = 'failed';
      }
    });
    console.error(`[pipeline] Case ${caseId} failed:`, message);
  }
}

// --- Express App ---
async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(attachAuth);

  // Initialize seed DB immediately
  getDb();

  // --- System & Auth Routes ---
  app.get('/api/system/status', (_req, res) => {
    res.json({
      geminiConfigured: isGeminiConfigured(),
      runtimeEngine: 'Node.js / Express + Gemini Interactions API (Live Preview)',
      transcriptionModel: TRANSCRIPTION_MODEL,
      analysisModel: ANALYSIS_MODEL,
      ttsDemoModel: TTS_DEMO_MODEL,
      maxUploadMb: MAX_UPLOAD_MB,
      pythonBackendPath: '/backend (FastAPI + SQLAlchemy + Celery/Redis + ReportLab reference package)',
      limitations: [
        'Live preview runs on Express + local persistent JSON store rather than Python/FastAPI, PostgreSQL, or Redis daemons.',
        'Direct inline audio transcription in preview supports files up to 25 MB; longer courtroom recordings should be chunked via the /backend worker pipeline or ffmpeg.',
        'Speaker roles default to Unknown and require human assignment — roles are never inferred from voice characteristics alone.',
      ],
    });
  });

  app.get('/api/auth/me', (req: AuthedRequest, res) => {
    res.json({
      user: req.authUser || null,
      isDemoSession: Boolean(req.isDemoSession),
      needsAdminSetup: !hasAdminUser(),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const schema = z.object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().email().max(120),
      password: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
      return;
    }
    const db = getDb();
    const emailLower = parsed.data.email.toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === emailLower)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    // First-run claim: first registered user becomes Admin, subsequent users default to Legal Analyst
    const role: UserRole = hasAdminUser() ? 'Legal Analyst' : 'Admin';
    const newUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name: parsed.data.name,
      email: emailLower,
      role,
      passwordHash: hashPassword(parsed.data.password),
      createdAt: new Date().toISOString(),
    };
    db.users.push(newUser);
    saveDb();

    const token = createSession(newUser.id, newUser.role, false);
    res.status(201).json({ token, user: toPublicUser(newUser), needsAdminSetup: false });
  });

  app.post('/api/auth/login', (req, res) => {
    const schema = z.object({
      email: z.string().trim().email(),
      password: z.string().min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid email and password.' });
      return;
    }
    const db = getDb();
    const user = db.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = createSession(user.id, user.role, false);
    res.json({ token, user: toPublicUser(user), needsAdminSetup: !hasAdminUser() });
  });

  app.post('/api/auth/demo', (_req, res) => {
    const token = createSession('demo-reviewer', 'Legal Analyst', true);
    res.json({
      token,
      user: {
        id: 'demo-reviewer',
        name: 'Capstone Reviewer (Demo)',
        email: 'demo-reviewer@example.local',
        role: 'Legal Analyst',
        createdAt: new Date().toISOString(),
      },
      isDemoSession: true,
      needsAdminSetup: !hasAdminUser(),
    });
  });

  app.post('/api/auth/logout', (req: AuthedRequest, res) => {
    revokeSession(req.authToken);
    res.json({ ok: true });
  });

  // --- Dashboard ---
  app.get('/api/dashboard', (_req, res) => {
    const db = getDb();
    const counts = computeDashboardCounts({
      cases: db.cases,
      audioFiles: db.audioFiles,
      speakers: db.speakers,
      entities: db.legalEntities,
      evidence: db.evidenceReferences,
      contradictions: db.contradictions,
    });

    const catCount = new Map<string, number>();
    for (const ent of db.legalEntities) {
      catCount.set(ent.category, (catCount.get(ent.category) || 0) + 1);
    }
    const entityDistribution = [...catCount.entries()]
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);

    const confCounts = countConfidenceLevels([
      ...db.legalEntities,
      ...db.evidenceReferences,
      ...db.contradictions,
    ]);

    // Activity timeline grouped by case / month
    const activitySeries = db.cases.slice(-6).map((c) => ({
      label: c.caseNumber,
      recordings: db.audioFiles.filter((a) => a.caseId === c.id).length,
      segments: db.transcriptSegments.filter((s) => s.caseId === c.id).length,
      findings:
        db.legalEntities.filter((e) => e.caseId === c.id).length +
        db.evidenceReferences.filter((e) => e.caseId === c.id).length +
        db.contradictions.filter((x) => x.caseId === c.id).length,
    }));

    const summary: DashboardSummary = {
      ...counts,
      totalReports: db.reports.length,
      hasDemoData: db.cases.some((c) => c.isDemo),
      activitySeries,
      entityDistribution,
      confidenceBreakdown: [
        { level: 'High', count: confCounts.High },
        { level: 'Medium', count: confCounts.Medium },
        { level: 'Low', count: confCounts.Low },
      ],
      recentCases: [...db.cases].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8),
      recentJobs: [...db.processingJobs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 6),
      recentReports: [...db.reports].sort((a, b) => b.generatedAt.localeCompare(a.generatedAt)).slice(0, 5),
    };

    res.json(summary);
  });

  // --- Cases ---
  app.get('/api/cases', (_req, res) => {
    const db = getDb();
    res.json(
      [...db.cases]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((c) => ({
          ...c,
          audioFile: db.audioFiles.find((a) => a.caseId === c.id) || null,
          speakerCount: db.speakers.filter((s) => s.caseId === c.id).length,
          entityCount: db.legalEntities.filter((e) => e.caseId === c.id).length,
          evidenceCount: db.evidenceReferences.filter((e) => e.caseId === c.id).length,
          contradictionCount: db.contradictions.filter((x) => x.caseId === c.id).length,
        }))
    );
  });

  app.post('/api/cases', (req: AuthedRequest, res) => {
    const schema = z.object({
      title: z.string().trim().min(3).max(160),
      description: z.string().trim().max(1500).default(''),
      courtName: z.string().trim().max(160).default(''),
      hearingDate: z.string().trim().max(32).default(''),
      caseNumber: z.string().trim().max(48).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid case details.' });
      return;
    }
    const db = getDb();
    const id = `case-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const caseRec = {
      id,
      caseNumber: parsed.data.caseNumber?.trim() || `LIT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
      title: parsed.data.title,
      description: parsed.data.description,
      courtName: parsed.data.courtName,
      hearingDate: parsed.data.hearingDate,
      status: 'Pending' as const,
      isDemo: false,
      ownerId: req.authUser?.id || null,
      createdAt: now,
      updatedAt: now,
    };
    db.cases.push(caseRec);
    saveDb();
    res.status(201).json(caseRec);
  });

  app.get('/api/cases/:caseId', (req, res) => {
    const detail = getCaseDetail(req.params.caseId);
    if (!detail) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    res.json(detail);
  });

  app.delete('/api/cases/:caseId', requireAuth, (req: AuthedRequest, res) => {
    const caseId = req.params.caseId;
    const perm = canModifyCase(req, caseId);
    if (!perm.allowed) {
      res.status(perm.status).json({ error: perm.error });
      return;
    }
    const db = getDb();
    const audioFiles = db.audioFiles.filter((a) => a.caseId === caseId);
    for (const a of audioFiles) {
      try {
        const p = resolveSafePath(UPLOAD_DIR, a.storageKey);
        if (fs.existsSync(p)) fs.unlinkSync(p);
      } catch {
        // Ignore missing placeholder
      }
    }
    db.cases = db.cases.filter((c) => c.id !== caseId);
    db.audioFiles = db.audioFiles.filter((a) => a.caseId !== caseId);
    db.transcriptions = db.transcriptions.filter((t) => t.caseId !== caseId);
    db.transcriptSegments = db.transcriptSegments.filter((s) => s.caseId !== caseId);
    db.speakers = db.speakers.filter((s) => s.caseId !== caseId);
    db.legalEntities = db.legalEntities.filter((e) => e.caseId !== caseId);
    db.evidenceReferences = db.evidenceReferences.filter((e) => e.caseId !== caseId);
    db.contradictions = db.contradictions.filter((c) => c.caseId !== caseId);
    db.legalInsights = db.legalInsights.filter((i) => i.caseId !== caseId);
    db.processingJobs = db.processingJobs.filter((j) => j.caseId !== caseId);
    db.reports = db.reports.filter((r) => r.caseId !== caseId);
    db.reviewNotes = db.reviewNotes.filter((n) => n.caseId !== caseId);
    saveDb();
    res.json({ deleted: true, caseId });
  });

  // --- Audio Upload & Sample Generation ---
  app.post('/api/audio/upload', (req: AuthedRequest, res) => {
    upload.single('audio')(req, res, (err: unknown) => {
      if (err) {
        const msg = err instanceof Error ? err.message : 'File upload failed.';
        res.status(400).json({ error: msg });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No audio file provided.' });
        return;
      }

      const title = String(req.body.title || '').trim();
      const description = String(req.body.description || '').trim();
      const courtName = String(req.body.courtName || '').trim();
      const hearingDate = String(req.body.hearingDate || '').trim();
      const durationSeconds = Number(req.body.durationSeconds || 0);

      if (title.length < 3) {
        res.status(400).json({ error: 'Case title must be at least 3 characters long.' });
        return;
      }

      const ext = path.extname(file.originalname || '.wav').toLowerCase() || '.wav';
      const caseId = `case-${crypto.randomUUID().slice(0, 8)}`;
      const audioId = `audio-${crypto.randomUUID().slice(0, 8)}`;
      const storageKey = `${audioId}${ext}`;
      const safePath = resolveSafePath(UPLOAD_DIR, storageKey);
      fs.writeFileSync(safePath, file.buffer);

      const now = new Date().toISOString();
      const db = getDb();
      const caseRec = {
        id: caseId,
        caseNumber: `LIT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        title,
        description,
        courtName: courtName || 'Unspecified Forum',
        hearingDate: hearingDate || now.slice(0, 10),
        status: 'Pending' as const,
        isDemo: false,
        ownerId: req.authUser?.id || null,
        audioFileId: audioId,
        createdAt: now,
        updatedAt: now,
      };
      const audioRec = {
        id: audioId,
        caseId,
        originalName: path.basename(file.originalname),
        mimeType: file.mimetype || 'audio/wav',
        sizeBytes: file.size,
        durationSeconds: Number.isFinite(durationSeconds) && durationSeconds > 0 ? Math.round(durationSeconds) : 0,
        storageKey,
        uploadedAt: now,
        hasPlayableFile: true,
      };

      db.cases.push(caseRec);
      db.audioFiles.push(audioRec);
      saveDb();

      res.status(201).json({ case: caseRec, audioFile: audioRec });
    });
  });

  app.post('/api/audio/generate-sample', async (req: AuthedRequest, res) => {
    try {
      const sample = await generateSyntheticSampleAudio();
      const caseId = `case-${crypto.randomUUID().slice(0, 8)}`;
      const audioId = `audio-${crypto.randomUUID().slice(0, 8)}`;
      const storageKey = `${audioId}.wav`;
      const safePath = resolveSafePath(UPLOAD_DIR, storageKey);
      fs.writeFileSync(safePath, sample.wavBuffer);

      const now = new Date().toISOString();
      const db = getDb();
      const caseRec = {
        id: caseId,
        caseNumber: `SYN-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
        title: 'Northstar Cold Logistics v. Harborline Foods (Synthetic Audio)',
        description: sample.scriptSummary,
        courtName: 'Synthetic Demo Hearing Room',
        hearingDate: now.slice(0, 10),
        status: 'Pending' as const,
        isDemo: false,
        ownerId: req.authUser?.id || null,
        audioFileId: audioId,
        createdAt: now,
        updatedAt: now,
      };
      const audioRec = {
        id: audioId,
        caseId,
        originalName: sample.filename,
        mimeType: 'audio/wav',
        sizeBytes: sample.wavBuffer.byteLength,
        durationSeconds: Math.round(sample.wavBuffer.byteLength / (24000 * 2)),
        storageKey,
        sampleRate: '24 kHz',
        channels: 1,
        uploadedAt: now,
        hasPlayableFile: true,
      };

      db.cases.push(caseRec);
      db.audioFiles.push(audioRec);
      saveDb();

      res.status(201).json({ case: caseRec, audioFile: audioRec });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate synthetic sample audio.';
      res.status(502).json({ error: msg });
    }
  });

  app.get('/api/audio/:caseId/stream', (req, res) => {
    const db = getDb();
    const audioRec = db.audioFiles.find((a) => a.caseId === req.params.caseId);
    if (!audioRec || !audioRec.hasPlayableFile) {
      res.status(404).json({ error: 'No stored audio file available for playback on this demo fixture.' });
      return;
    }
    try {
      const filePath = resolveSafePath(UPLOAD_DIR, audioRec.storageKey);
      if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Audio file not found on disk.' });
        return;
      }
      res.setHeader('Content-Type', audioRec.mimeType || 'audio/wav');
      res.setHeader('Accept-Ranges', 'bytes');
      res.sendFile(filePath);
    } catch {
      res.status(400).json({ error: 'Invalid audio storage path.' });
    }
  });

  app.post('/api/audio/:caseId/process', (req: AuthedRequest, res) => {
    const { caseId } = req.params;
    const db = getDb();
    const caseRec = db.cases.find((c) => c.id === caseId);
    const audioRec = db.audioFiles.find((a) => a.caseId === caseId);
    if (!caseRec || !audioRec) {
      res.status(404).json({ error: 'Case or uploaded audio file not found.' });
      return;
    }
    if (!audioRec.hasPlayableFile) {
      res.status(400).json({
        error: 'This synthetic demo fixture already has pre-seeded analysis results. Upload an audio recording to run live Gemini transcription.',
      });
      return;
    }
    const existingActive = db.processingJobs.find(
      (j) => j.caseId === caseId && (j.status === 'queued' || j.status === 'processing')
    );
    if (existingActive) {
      res.json(existingActive);
      return;
    }

    const now = new Date().toISOString();
    const job: ProcessingJobRecord = {
      id: `job-${crypto.randomUUID().slice(0, 8)}`,
      caseId,
      status: 'queued',
      progress: 10,
      currentStep: 'Queued for asynchronous Gemini processing...',
      steps: createInitialSteps(),
      createdAt: now,
      updatedAt: now,
    };
    caseRec.status = 'Processing';
    caseRec.updatedAt = now;
    db.processingJobs.push(job);
    saveDb();

    // Launch async background job without blocking HTTP response
    setTimeout(() => {
      void runAsyncProcessingPipeline(caseId, job.id);
    }, 150);

    res.status(202).json(job);
  });

  // --- Jobs ---
  app.get('/api/jobs', (_req, res) => {
    const db = getDb();
    res.json([...db.processingJobs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  });

  app.get('/api/jobs/:jobId', (req, res) => {
    const db = getDb();
    const job = db.processingJobs.find((j) => j.id === req.params.jobId);
    if (!job) {
      res.status(404).json({ error: 'Processing job not found.' });
      return;
    }
    res.json(job);
  });

  // --- Transcripts, Speakers, Entities, Evidence, Contradictions, Insights ---
  app.get('/api/transcripts/:caseId', (req, res) => {
    const db = getDb();
    const transcription = db.transcriptions.find((t) => t.caseId === req.params.caseId) || null;
    const segments = db.transcriptSegments
      .filter((s) => s.caseId === req.params.caseId)
      .sort((a, b) => a.startSeconds - b.startSeconds);
    res.json({ transcription, segments });
  });

  app.patch('/api/transcripts/segments/:segmentId', (req: AuthedRequest, res) => {
    const schema = z.object({
      text: z.string().trim().min(1).max(4000).optional(),
      speakerKey: z.string().trim().min(1).max(60).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid transcript segment update.' });
      return;
    }
    const db = getDb();
    const seg = db.transcriptSegments.find((s) => s.id === req.params.segmentId);
    if (!seg) {
      res.status(404).json({ error: 'Transcript segment not found.' });
      return;
    }
    if (parsed.data.text !== undefined) {
      seg.text = parsed.data.text;
      seg.isEdited = true;
    }
    if (parsed.data.speakerKey !== undefined) {
      const targetSpeaker = db.speakers.find(
        (sp) => sp.caseId === seg.caseId && sp.speakerKey === parsed.data.speakerKey
      );
      if (targetSpeaker) {
        seg.speakerKey = targetSpeaker.speakerKey;
        seg.speakerId = targetSpeaker.id;
        // Recompute speaker segment counts
        for (const sp of db.speakers.filter((x) => x.caseId === seg.caseId)) {
          const spSegs = db.transcriptSegments.filter((x) => x.caseId === seg.caseId && x.speakerKey === sp.speakerKey);
          sp.segmentCount = spSegs.length;
          sp.totalDurationSeconds = spSegs.reduce((sum, x) => sum + Math.max(1, x.endSeconds - x.startSeconds), 0);
        }
      }
    }
    saveDb();
    res.json(seg);
  });

  app.get('/api/speakers/:caseId', (req, res) => {
    const db = getDb();
    res.json(db.speakers.filter((s) => s.caseId === req.params.caseId));
  });

  app.patch('/api/speakers/:speakerId', (req: AuthedRequest, res) => {
    const schema = z.object({
      label: z.string().trim().min(1).max(60).optional(),
      assignedRole: z.string().trim().min(1).max(60).optional(),
      displayName: z.string().trim().max(100).optional(),
      notes: z.string().trim().max(500).optional(),
      manuallyVerified: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid speaker update payload.' });
      return;
    }
    const db = getDb();
    const speaker = db.speakers.find((s) => s.id === req.params.speakerId);
    if (!speaker) {
      res.status(404).json({ error: 'Speaker not found.' });
      return;
    }
    if (parsed.data.label !== undefined) speaker.label = parsed.data.label;
    if (parsed.data.assignedRole !== undefined) speaker.assignedRole = parsed.data.assignedRole;
    if (parsed.data.displayName !== undefined) speaker.displayName = parsed.data.displayName;
    if (parsed.data.notes !== undefined) speaker.notes = parsed.data.notes;
    if (parsed.data.manuallyVerified !== undefined) {
      speaker.manuallyVerified = parsed.data.manuallyVerified;
    } else if (parsed.data.assignedRole && parsed.data.assignedRole !== 'Unknown') {
      speaker.manuallyVerified = true;
    }
    saveDb();
    res.json(speaker);
  });

  app.get('/api/entities/:caseId', (req, res) => {
    const db = getDb();
    res.json(db.legalEntities.filter((e) => e.caseId === req.params.caseId));
  });

  app.patch('/api/entities/:entityId', (req, res) => {
    const schema = z.object({
      reviewStatus: z.enum(['Unreviewed', 'Verified', 'Flagged', 'Rejected']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid review status.' });
      return;
    }
    const db = getDb();
    const ent = db.legalEntities.find((e) => e.id === req.params.entityId);
    if (!ent) {
      res.status(404).json({ error: 'Entity not found.' });
      return;
    }
    ent.reviewStatus = parsed.data.reviewStatus as ReviewStatus;
    saveDb();
    res.json(ent);
  });

  app.get('/api/evidence/:caseId', (req, res) => {
    const db = getDb();
    res.json(db.evidenceReferences.filter((e) => e.caseId === req.params.caseId));
  });

  app.patch('/api/evidence/:evidenceId', (req, res) => {
    const schema = z.object({
      reviewStatus: z.enum(['Unreviewed', 'Verified', 'Flagged', 'Rejected']),
      reviewNote: z.string().trim().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid evidence update.' });
      return;
    }
    const db = getDb();
    const ev = db.evidenceReferences.find((e) => e.id === req.params.evidenceId);
    if (!ev) {
      res.status(404).json({ error: 'Evidence reference not found.' });
      return;
    }
    ev.reviewStatus = parsed.data.reviewStatus;
    if (parsed.data.reviewNote !== undefined) ev.reviewNote = parsed.data.reviewNote;
    saveDb();
    res.json(ev);
  });

  app.get('/api/contradictions/:caseId', (req, res) => {
    const db = getDb();
    res.json(db.contradictions.filter((c) => c.caseId === req.params.caseId));
  });

  app.patch('/api/contradictions/:contradictionId', (req, res) => {
    const schema = z.object({
      reviewStatus: z.enum(['Unreviewed', 'Verified', 'Flagged', 'Rejected']),
      reviewNote: z.string().trim().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid contradiction update.' });
      return;
    }
    const db = getDb();
    const con = db.contradictions.find((c) => c.id === req.params.contradictionId);
    if (!con) {
      res.status(404).json({ error: 'Contradiction record not found.' });
      return;
    }
    con.reviewStatus = parsed.data.reviewStatus;
    if (parsed.data.reviewNote !== undefined) con.reviewNote = parsed.data.reviewNote;
    saveDb();
    res.json(con);
  });

  app.get('/api/insights/:caseId', (req, res) => {
    const db = getDb();
    const insights = db.legalInsights.find((i) => i.caseId === req.params.caseId) || null;
    res.json(insights);
  });

  // --- Human Review Notes ---
  app.get('/api/notes/:caseId', (req, res) => {
    const db = getDb();
    res.json(
      db.reviewNotes
        .filter((n) => n.caseId === req.params.caseId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    );
  });

  app.post('/api/notes/:caseId', (req: AuthedRequest, res) => {
    const schema = z.object({
      targetType: z.enum(['case', 'transcript', 'entity', 'evidence', 'contradiction', 'insight']).default('case'),
      targetId: z.string().optional(),
      content: z.string().trim().min(2).max(1500),
      authorName: z.string().trim().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Review note cannot be empty.' });
      return;
    }
    const db = getDb();
    if (!db.cases.some((c) => c.id === req.params.caseId)) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    const note = {
      id: `note-${crypto.randomUUID().slice(0, 8)}`,
      caseId: req.params.caseId,
      targetType: parsed.data.targetType,
      targetId: parsed.data.targetId,
      authorName: req.authUser?.name || parsed.data.authorName || 'Human Reviewer',
      authorRole: req.authUser?.role || 'Reviewer',
      content: parsed.data.content,
      createdAt: new Date().toISOString(),
    };
    db.reviewNotes.push(note);
    saveDb();
    res.status(201).json(note);
  });

  // --- Reports (Real Downloadable PDF) ---
  app.get('/api/reports', (_req, res) => {
    const db = getDb();
    res.json([...db.reports].sort((a, b) => b.generatedAt.localeCompare(a.generatedAt)));
  });

  app.post('/api/reports/:caseId/generate', async (req: AuthedRequest, res) => {
    const payload = getCaseDetail(req.params.caseId);
    if (!payload) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    const includeTranscript = req.body?.includeTranscript !== false;
    const reportId = `rep-${crypto.randomUUID().slice(0, 8)}`;
    const filename = `${reportId}.pdf`;
    const outputPath = resolveSafePath(REPORTS_DIR, filename);

    try {
      const { pageCount, sizeBytes } = await generateCasePdfReport({
        payload,
        outputPath,
        generatedBy: req.authUser?.name || 'Legal Reviewer',
        includeTranscript,
      });

      const db = getDb();
      const reportRecord = {
        id: reportId,
        caseId: payload.case.id,
        caseTitle: payload.case.title,
        caseNumber: payload.case.caseNumber,
        generatedBy: req.authUser?.name || 'Legal Reviewer',
        generatedAt: new Date().toISOString(),
        format: 'PDF' as const,
        pageCount,
        sizeBytes,
        includesTranscript: includeTranscript,
        isDemo: payload.case.isDemo,
      };
      db.reports.push(reportRecord);
      saveDb();
      res.status(201).json(reportRecord);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'PDF report generation failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/reports/:reportId/download', async (req, res) => {
    const db = getDb();
    const report = db.reports.find((r) => r.id === req.params.reportId);
    if (!report) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    const filePath = resolveSafePath(REPORTS_DIR, `${report.id}.pdf`);
    if (!fs.existsSync(filePath)) {
      // Lazily render PDF for pre-seeded demo report entries
      const payload = getCaseDetail(report.caseId);
      if (!payload) {
        res.status(404).json({ error: 'Source case no longer exists.' });
        return;
      }
      await generateCasePdfReport({
        payload,
        outputPath: filePath,
        generatedBy: report.generatedBy,
        includeTranscript: report.includesTranscript,
      });
    }
    const safeFilename = `${report.caseNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}_legal_insight_report.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.sendFile(filePath);
  });

  // --- Vite / Static Serving ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Legal Insight Transcriber running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
