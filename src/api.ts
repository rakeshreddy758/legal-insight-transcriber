import type {
  AudioFileRecord,
  CaseDetailPayload,
  CaseRecord,
  ContradictionRecord,
  DashboardSummary,
  EvidenceReferenceRecord,
  LegalEntityRecord,
  ProcessingJobRecord,
  ReportRecord,
  ReviewNoteRecord,
  ReviewStatus,
  ServiceStatus,
  SpeakerRecord,
  TranscriptSegment,
  User,
} from './types';

let inMemoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (inMemoryAuthToken) {
    headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getSystemStatus: () => request<ServiceStatus>('/api/system/status'),

  // Auth
  getMe: () => request<{ user: User | null; isDemoSession: boolean; needsAdminSetup: boolean }>('/api/auth/me'),
  login: (email: string, password: string) =>
    request<{ token: string; user: User; needsAdminSetup: boolean }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (name: string, email: string, password: string) =>
    request<{ token: string; user: User; needsAdminSetup: boolean }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    }),
  startDemoSession: () =>
    request<{ token: string; user: User; isDemoSession: boolean; needsAdminSetup: boolean }>('/api/auth/demo', {
      method: 'POST',
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  // Dashboard & Cases
  getDashboard: () => request<DashboardSummary>('/api/dashboard'),
  getCases: () =>
    request<
      (CaseRecord & {
        audioFile: AudioFileRecord | null;
        speakerCount: number;
        entityCount: number;
        evidenceCount: number;
        contradictionCount: number;
      })[]
    >('/api/cases'),
  getCaseDetail: (caseId: string) => request<CaseDetailPayload>(`/api/cases/${encodeURIComponent(caseId)}`),
  deleteCase: (caseId: string) =>
    request<{ deleted: boolean; caseId: string }>(`/api/cases/${encodeURIComponent(caseId)}`, {
      method: 'DELETE',
    }),

  // Upload & Processing
  uploadAudio: (
    formData: FormData,
    onProgress?: (percent: number) => void
  ): Promise<{ case: CaseRecord; audioFile: AudioFileRecord }> =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/audio/upload');
      if (inMemoryAuthToken) {
        xhr.setRequestHeader('Authorization', `Bearer ${inMemoryAuthToken}`);
      }
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProgress) {
          onProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText));
          } catch {
            reject(new Error('Invalid server response after upload.'));
          }
        } else {
          try {
            const err = JSON.parse(xhr.responseText);
            reject(new Error(err?.error || `Upload failed (${xhr.status})`));
          } catch {
            reject(new Error(`Upload failed (${xhr.status})`));
          }
        }
      };
      xhr.onerror = () => reject(new Error('Network error during audio upload.'));
      xhr.send(formData);
    }),

  generateSampleAudio: () =>
    request<{ case: CaseRecord; audioFile: AudioFileRecord }>('/api/audio/generate-sample', {
      method: 'POST',
    }),

  startProcessing: (caseId: string) =>
    request<ProcessingJobRecord>(`/api/audio/${encodeURIComponent(caseId)}/process`, {
      method: 'POST',
    }),

  getJob: (jobId: string) => request<ProcessingJobRecord>(`/api/jobs/${encodeURIComponent(jobId)}`),

  // Edits & Annotations
  updateSegment: (segmentId: string, body: { text?: string; speakerKey?: string }) =>
    request<TranscriptSegment>(`/api/transcripts/segments/${encodeURIComponent(segmentId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  updateSpeaker: (
    speakerId: string,
    body: {
      label?: string;
      assignedRole?: string;
      displayName?: string;
      notes?: string;
      manuallyVerified?: boolean;
    }
  ) =>
    request<SpeakerRecord>(`/api/speakers/${encodeURIComponent(speakerId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  updateEntityReview: (entityId: string, reviewStatus: ReviewStatus) =>
    request<LegalEntityRecord>(`/api/entities/${encodeURIComponent(entityId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ reviewStatus }),
    }),

  updateEvidenceReview: (evidenceId: string, reviewStatus: ReviewStatus, reviewNote?: string) =>
    request<EvidenceReferenceRecord>(`/api/evidence/${encodeURIComponent(evidenceId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ reviewStatus, reviewNote }),
    }),

  updateContradictionReview: (contradictionId: string, reviewStatus: ReviewStatus, reviewNote?: string) =>
    request<ContradictionRecord>(`/api/contradictions/${encodeURIComponent(contradictionId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ reviewStatus, reviewNote }),
    }),

  addReviewNote: (
    caseId: string,
    body: {
      targetType: ReviewNoteRecord['targetType'];
      targetId?: string;
      content: string;
      authorName?: string;
    }
  ) =>
    request<ReviewNoteRecord>(`/api/notes/${encodeURIComponent(caseId)}`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Reports
  getReports: () => request<ReportRecord[]>('/api/reports'),
  generateReport: (caseId: string, includeTranscript = true) =>
    request<ReportRecord>(`/api/reports/${encodeURIComponent(caseId)}/generate`, {
      method: 'POST',
      body: JSON.stringify({ includeTranscript }),
    }),
  getReportDownloadUrl: (reportId: string) => `/api/reports/${encodeURIComponent(reportId)}/download`,
};
