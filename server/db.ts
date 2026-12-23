import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AudioFileRecord,
  CaseRecord,
  ContradictionRecord,
  EvidenceReferenceRecord,
  LegalEntityRecord,
  LegalInsightsRecord,
  ProcessingJobRecord,
  ReportRecord,
  ReviewNoteRecord,
  SpeakerRecord,
  TranscriptSegment,
  TranscriptionRecord,
  User,
  UserRole,
} from '../src/types';
import { createSeedDatabase } from './seedData';

export interface StoredUser extends User {
  passwordHash: string;
}

export interface DatabaseSchema {
  users: StoredUser[];
  cases: CaseRecord[];
  audioFiles: AudioFileRecord[];
  transcriptions: TranscriptionRecord[];
  transcriptSegments: TranscriptSegment[];
  speakers: SpeakerRecord[];
  legalEntities: LegalEntityRecord[];
  evidenceReferences: EvidenceReferenceRecord[];
  contradictions: ContradictionRecord[];
  legalInsights: LegalInsightsRecord[];
  processingJobs: ProcessingJobRecord[];
  reports: ReportRecord[];
  reviewNotes: ReviewNoteRecord[];
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOAD_DIR = path.resolve(process.cwd(), process.env.UPLOAD_STORAGE_DIR || 'data/uploads');
export const REPORTS_DIR = path.resolve(process.cwd(), 'data/reports');
const DB_FILE = path.join(DATA_DIR, 'store.json');

function ensureDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
}

export function resolveSafePath(baseDir: string, storageKey: string): string {
  const safeName = path.basename(storageKey);
  const resolved = path.resolve(baseDir, safeName);
  const normalizedBase = path.resolve(baseDir) + path.sep;
  if (!resolved.startsWith(normalizedBase)) {
    throw new Error('Invalid file storage path.');
  }
  return resolved;
}

let dbCache: DatabaseSchema | null = null;

export function getDb(): DatabaseSchema {
  ensureDirectories();
  if (dbCache) return dbCache;
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      dbCache = JSON.parse(raw) as DatabaseSchema;
      return dbCache;
    } catch {
      // Fall back to fresh seed if file is corrupted
    }
  }
  dbCache = createSeedDatabase();
  saveDb();
  return dbCache;
}

export function saveDb(): void {
  if (!dbCache) return;
  ensureDirectories();
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(dbCache, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

// --- Password Hashing (scrypt + random salt) ---
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function toPublicUser(user: StoredUser): User {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

// --- Server-Side In-Memory Session Store (Bearer Token) ---
interface SessionEntry {
  userId: string;
  role: UserRole;
  isDemoSession: boolean;
  expiresAt: number;
}

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const sessions = new Map<string, SessionEntry>();

export function createSession(userId: string, role: UserRole, isDemoSession = false): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, {
    userId,
    role,
    isDemoSession,
    expiresAt: Date.now() + SESSION_TTL_MS,
  });
  return token;
}

export function getSession(token: string | undefined): (SessionEntry & { user: User }) | null {
  if (!token) return null;
  const entry = sessions.get(token);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    sessions.delete(token);
    return null;
  }
  if (entry.isDemoSession) {
    return {
      ...entry,
      user: {
        id: 'demo-reviewer',
        name: 'Capstone Reviewer (Demo)',
        email: 'demo-reviewer@example.local',
        role: 'Legal Analyst',
        createdAt: new Date().toISOString(),
      },
    };
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === entry.userId);
  if (!user) {
    sessions.delete(token);
    return null;
  }
  return { ...entry, user: toPublicUser(user) };
}

export function revokeSession(token: string | undefined): void {
  if (token) {
    sessions.delete(token);
  }
}

export function hasAdminUser(): boolean {
  const db = getDb();
  return db.users.some((u) => u.role === 'Admin');
}
