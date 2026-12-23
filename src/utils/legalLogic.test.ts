import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTranscriptPlainText,
  computeDashboardCounts,
  countConfidenceLevels,
  filterTranscriptSegments,
  formatDuration,
  formatFileSize,
  getSpeakerDisplayTitle,
  parseTimestampToSeconds,
  validateAudioFileClient,
} from './legalLogic';
import type { CaseRecord, SpeakerRecord, TranscriptSegment } from '../types';

test('validateAudioFileClient accepts valid MP3/WAV and rejects unsupported types or oversized files', () => {
  assert.equal(validateAudioFileClient({ name: 'hearing.mp3', size: 1024 * 500, type: 'audio/mpeg' }).valid, true);
  assert.equal(validateAudioFileClient({ name: 'session.wav', size: 4096, type: 'audio/wav' }).valid, true);
  assert.equal(validateAudioFileClient({ name: 'brief.pdf', size: 1024, type: 'application/pdf' }).valid, false);
  assert.equal(validateAudioFileClient({ name: 'empty.wav', size: 0, type: 'audio/wav' }).valid, false);
  assert.equal(validateAudioFileClient({ name: 'huge.wav', size: 30 * 1024 * 1024, type: 'audio/wav' }).valid, false);
});

test('formatDuration and parseTimestampToSeconds round-trip HH:MM:SS correctly', () => {
  assert.equal(formatDuration(0), '00:00:00');
  assert.equal(formatDuration(72), '00:01:12');
  assert.equal(formatDuration(3665), '01:01:05');
  assert.equal(parseTimestampToSeconds('00:01:12'), 72);
  assert.equal(parseTimestampToSeconds('01:01:05'), 3665);
  assert.equal(parseTimestampToSeconds('02:15'), 135);
});

test('formatFileSize formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatFileSize(0), '0 B');
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(5 * 1024 * 1024), '5.00 MB');
});

test('getSpeakerDisplayTitle keeps Unknown roles explicit', () => {
  const unknownSpeaker: SpeakerRecord = {
    id: '1',
    caseId: 'c1',
    speakerKey: 'SPEAKER_3',
    label: 'Speaker 3',
    assignedRole: 'Unknown',
    displayName: '',
    notes: '',
    segmentCount: 2,
    totalDurationSeconds: 20,
    manuallyVerified: false,
  };
  const verifiedSpeaker: SpeakerRecord = {
    ...unknownSpeaker,
    label: 'Speaker 1',
    assignedRole: 'Judge',
    displayName: 'Presiding Officer',
    manuallyVerified: true,
  };
  assert.equal(getSpeakerDisplayTitle(unknownSpeaker, 'SPEAKER_3'), 'Speaker 3 (Role unknown)');
  assert.equal(getSpeakerDisplayTitle(verifiedSpeaker, 'SPEAKER_1'), 'Presiding Officer – Judge');
});

test('filterTranscriptSegments filters by speaker and search keyword', () => {
  const segs: TranscriptSegment[] = [
    {
      id: 's1',
      caseId: 'c1',
      transcriptionId: 't1',
      speakerId: 'sp1',
      speakerKey: 'SPEAKER_1',
      startSeconds: 12,
      endSeconds: 18,
      timestamp: '00:00:12',
      text: 'The witness confirms Exhibit B was signed.',
      confidence: 'High',
      confidenceReason: 'Clear audio',
    },
    {
      id: 's2',
      caseId: 'c1',
      transcriptionId: 't1',
      speakerId: 'sp2',
      speakerKey: 'SPEAKER_2',
      startSeconds: 19,
      endSeconds: 24,
      timestamp: '00:00:19',
      text: 'I disagree with that statement.',
      confidence: 'Medium',
      confidenceReason: 'Mild noise',
    },
  ];
  assert.equal(filterTranscriptSegments(segs, '', 'all').length, 2);
  assert.equal(filterTranscriptSegments(segs, '', 'SPEAKER_2').length, 1);
  assert.equal(filterTranscriptSegments(segs, 'exhibit b', 'all')[0]?.id, 's1');
  assert.equal(filterTranscriptSegments(segs, '00:00:19', 'all')[0]?.id, 's2');
});

test('countConfidenceLevels and buildTranscriptPlainText produce accurate results', () => {
  const counts = countConfidenceLevels([
    { confidence: 'High' },
    { confidence: 'High' },
    { confidence: 'Medium' },
    { confidence: 'Low' },
  ]);
  assert.deepEqual(counts, { High: 2, Medium: 1, Low: 1 });

  const c: CaseRecord = {
    id: 'c1',
    caseNumber: 'CV-2026-0001',
    title: 'Demo Case',
    description: '',
    courtName: 'Test Court',
    hearingDate: '2026-03-01',
    status: 'Completed',
    isDemo: true,
    ownerId: null,
    createdAt: '',
    updatedAt: '',
  };
  const txt = buildTranscriptPlainText(c, [], []);
  assert.match(txt, /CV-2026-0001/);
  assert.match(txt, /SYNTHETIC DEMO DATA/);

  const dash = computeDashboardCounts({
    cases: [c],
    audioFiles: [],
    speakers: [],
    entities: [],
    evidence: [],
    contradictions: [],
  });
  assert.equal(dash.totalCases, 1);
  assert.equal(dash.completedTranscriptions, 1);
});
