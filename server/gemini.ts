import { GoogleGenAI } from '@google/genai';

export const TRANSCRIPTION_MODEL = 'gemini-3.5-transcribe';
export const ANALYSIS_MODEL = 'gemini-helium';
export const TTS_DEMO_MODEL = 'gemini-3.8-flash-tts';

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 0 && key !== 'MY_GEMINI_API_KEY');
}

let cachedAi: GoogleGenAI | null = null;
let cachedAudioAi: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Configure it in Settings > Secrets to enable live audio transcription and AI legal analysis.'
    );
  }
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAi;
}

function getAudioAiClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Configure it in Settings > Secrets to enable live audio transcription and speech generation.'
    );
  }
  if (!cachedAudioAi) {
    cachedAudioAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAudioAi;
}

function normalizeAudioMimeType(mimeType: string, filename: string): string {
  const lower = (mimeType || '').toLowerCase();
  if (lower === 'audio/wave' || lower === 'audio/x-wav') return 'audio/wav';
  if (lower === 'audio/mpeg') return 'audio/mp3';
  if (lower === 'audio/x-m4a' || lower === 'audio/m4a') return 'audio/mp4';
  if (lower.startsWith('audio/')) return lower;

  const fn = filename.toLowerCase();
  if (fn.endsWith('.wav')) return 'audio/wav';
  if (fn.endsWith('.m4a') || fn.endsWith('.mp4')) return 'audio/mp4';
  if (fn.endsWith('.ogg')) return 'audio/ogg';
  if (fn.endsWith('.webm')) return 'audio/webm';
  if (fn.endsWith('.flac')) return 'audio/flac';
  if (fn.endsWith('.aac')) return 'audio/aac';
  return 'audio/mp3';
}

function safeParseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw || !raw.trim()) return fallback;
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as T;
    }
    const arrStart = trimmed.indexOf('[');
    const arrEnd = trimmed.lastIndexOf(']');
    if (arrStart >= 0 && arrEnd > arrStart) {
      return JSON.parse(trimmed.slice(arrStart, arrEnd + 1)) as T;
    }
    throw new Error('Model returned malformed JSON output during legal analysis.');
  }
}

export async function transcribeAudioWithGemini(params: {
  audioBuffer: Buffer;
  mimeType: string;
  filename: string;
}): Promise<{ rawTranscript: string; mimeUsed: string }> {
  const audioAi = getAudioAiClient();
  const mimeUsed = normalizeAudioMimeType(params.mimeType, params.filename);
  const base64Audio = params.audioBuffer.toString('base64');

  const interaction = await audioAi.interactions.create({
    model: TRANSCRIPTION_MODEL,
    input: [
      {
        type: 'audio',
        data: base64Audio,
        mime_type: mimeUsed,
      },
      {
        type: 'text',
        text: 'Transcribe this legal or courtroom audio recording verbatim. Preserve exact wording, speaker turns when audible, hesitations when meaningful, numbers, dates, and case references. Do not summarize or invent text.',
      },
    ],
    store: false,
  });

  const text = interaction.output_text?.trim() || '';
  if (!text) {
    throw new Error('Speech recognition returned an empty transcript. Verify that the uploaded file contains clear speech.');
  }
  return { rawTranscript: text, mimeUsed };
}

export interface DiarizedSegmentOutput {
  speakerKey: string;
  speakerLabel: string;
  startSeconds: number;
  endSeconds: number;
  timestamp: string;
  text: string;
  confidence: 'High' | 'Medium' | 'Low';
  confidenceReason: string;
}

export async function structureDiarizationWithGemini(params: {
  rawTranscript: string;
  estimatedDurationSeconds: number;
}): Promise<{ segments: DiarizedSegmentOutput[]; language: string }> {
  const ai = getAiClient();
  const durationHint =
    params.estimatedDurationSeconds > 0
      ? `Approximate recording duration: ${Math.round(params.estimatedDurationSeconds)} seconds.`
      : 'Recording duration is unknown; estimate realistic monotonically increasing timestamps based on ~130 words per minute.';

  const interaction = await ai.interactions.create({
    model: ANALYSIS_MODEL,
    system_instruction:
      'You are an assistant structuring raw speech-to-text transcripts from legal proceedings into timestamped speaker segments. CRITICAL RULES: (1) Preserve every factual word of the original transcript verbatim — never fabricate dialogue. (2) Assign strictly neutral speaker identifiers like SPEAKER_1 / "Speaker 1", SPEAKER_2 / "Speaker 2". NEVER assign legal roles (Judge, Lawyer, Witness) automatically from text or voice alone. (3) Provide honest confidence levels (High, Medium, Low) reflecting clarity of speaker turn boundaries, not statistical probabilities.',
    input: `${durationHint}\n\nRaw transcript:\n${params.rawTranscript}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          language: { type: 'string' },
          segments: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                speakerKey: { type: 'string', description: 'Neutral ID like SPEAKER_1' },
                speakerLabel: { type: 'string', description: 'Neutral label like Speaker 1' },
                startSeconds: { type: 'number' },
                endSeconds: { type: 'number' },
                timestamp: { type: 'string', description: 'HH:MM:SS format' },
                text: { type: 'string' },
                confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                confidenceReason: { type: 'string' },
              },
              required: [
                'speakerKey',
                'speakerLabel',
                'startSeconds',
                'endSeconds',
                'timestamp',
                'text',
                'confidence',
                'confidenceReason',
              ],
            },
          },
        },
        required: ['language', 'segments'],
      },
    },
  });

  const parsed = safeParseJson<{ language: string; segments: DiarizedSegmentOutput[] }>(
    interaction.output_text,
    { language: 'en-US', segments: [] }
  );

  if (!parsed.segments.length) {
    return {
      language: parsed.language || 'en-US',
      segments: [
        {
          speakerKey: 'SPEAKER_1',
          speakerLabel: 'Speaker 1',
          startSeconds: 0,
          endSeconds: Math.max(10, Math.round(params.estimatedDurationSeconds || 30)),
          timestamp: '00:00:00',
          text: params.rawTranscript,
          confidence: 'Low',
          confidenceReason:
            'Automatic speaker turn separation could not confidently split turns; manual review recommended.',
        },
      ],
    };
  }

  return parsed;
}

export interface LegalAnalysisBundleOutput {
  entities: {
    category:
      | 'Person'
      | 'Organization'
      | 'Court'
      | 'Date'
      | 'Location'
      | 'Case Reference'
      | 'Legal Section'
      | 'Document Reference'
      | 'Financial Amount';
    name: string;
    contextNote: string;
    quote: string;
    timestamp: string;
    speakerLabel: string;
    confidence: 'High' | 'Medium' | 'Low';
    confidenceReason: string;
  }[];
  evidence: {
    title: string;
    description: string;
    category:
      | 'Document'
      | 'Agreement'
      | 'Contract'
      | 'Witness Statement'
      | 'Photograph'
      | 'Audio/Video Recording'
      | 'Physical Evidence'
      | 'Other';
    mentionedBy: string;
    timestamp: string;
    supportingText: string;
    confidence: 'High' | 'Medium' | 'Low';
    confidenceReason: string;
  }[];
  contradictions: {
    title: string;
    firstStatement: string;
    firstSpeaker: string;
    firstTimestamp: string;
    secondStatement: string;
    secondSpeaker: string;
    secondTimestamp: string;
    explanation: string;
    distinctionType:
      | 'Potential Contradiction'
      | 'Difference in Perspective'
      | 'Missing Context'
      | 'Unresolved Factual Question';
    confidence: 'High' | 'Medium' | 'Low';
    confidenceReason: string;
  }[];
  insights: {
    executiveSummary: string;
    caseOverview: string;
    importantStatements: {
      text: string;
      quote: string;
      timestamp: string;
      confidence: 'High' | 'Medium' | 'Low';
      confidenceReason: string;
    }[];
    keyParticipants: { label: string; roleNote: string; evidenceTimestamp: string }[];
    importantDates: { dateText: string; context: string; timestamp: string }[];
    unansweredQuestions: {
      text: string;
      quote: string;
      timestamp: string;
      confidence: 'High' | 'Medium' | 'Low';
      confidenceReason: string;
    }[];
    potentialReviewConcerns: {
      text: string;
      quote: string;
      timestamp: string;
      confidence: 'High' | 'Medium' | 'Low';
      confidenceReason: string;
    }[];
    suggestedHumanReviewAreas: string[];
  };
}

export async function analyzeLegalTranscriptWithGemini(params: {
  caseTitle: string;
  caseDescription: string;
  formattedTranscript: string;
}): Promise<LegalAnalysisBundleOutput> {
  const ai = getAiClient();

  const interaction = await ai.interactions.create({
    model: ANALYSIS_MODEL,
    system_instruction: `You are an AI legal review assistant supporting human legal reviewers.
CRITICAL RESPONSIBLE AI RULES:
1. Never fabricate legal facts, citations, statutes, dates, names, or evidence not explicitly present in the transcript.
2. If any required information is missing from the transcript, write exactly "Not found in transcript."
3. Every extracted entity, evidence item, contradiction, and insight MUST quote verbatim supporting text and its exact timestamp from the transcript.
4. For evidence references, never assert authenticity, admissibility, or legal proof.
5. For potential contradictions, clearly distinguish between a genuine Potential Contradiction, a Difference in Perspective, Missing Context, or an Unresolved Factual Question.
6. Confidence indicators (High, Medium, Low) are qualitative review cues based on transcript clarity — explain the reason for each level. Never present findings as legal advice or proven facts.`,
    input: `Case Title: ${params.caseTitle}
Case Description: ${params.caseDescription}

Timestamped Transcript:
${params.formattedTranscript}

Extract structured legal entities, evidence references, potential contradictions, and AI-assisted legal review insights in JSON matching the schema.`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          entities: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                category: {
                  type: 'string',
                  enum: [
                    'Person',
                    'Organization',
                    'Court',
                    'Date',
                    'Location',
                    'Case Reference',
                    'Legal Section',
                    'Document Reference',
                    'Financial Amount',
                  ],
                },
                name: { type: 'string' },
                contextNote: { type: 'string' },
                quote: { type: 'string' },
                timestamp: { type: 'string' },
                speakerLabel: { type: 'string' },
                confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                confidenceReason: { type: 'string' },
              },
              required: [
                'category',
                'name',
                'contextNote',
                'quote',
                'timestamp',
                'speakerLabel',
                'confidence',
                'confidenceReason',
              ],
            },
          },
          evidence: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                description: { type: 'string' },
                category: {
                  type: 'string',
                  enum: [
                    'Document',
                    'Agreement',
                    'Contract',
                    'Witness Statement',
                    'Photograph',
                    'Audio/Video Recording',
                    'Physical Evidence',
                    'Other',
                  ],
                },
                mentionedBy: { type: 'string' },
                timestamp: { type: 'string' },
                supportingText: { type: 'string' },
                confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                confidenceReason: { type: 'string' },
              },
              required: [
                'title',
                'description',
                'category',
                'mentionedBy',
                'timestamp',
                'supportingText',
                'confidence',
                'confidenceReason',
              ],
            },
          },
          contradictions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                firstStatement: { type: 'string' },
                firstSpeaker: { type: 'string' },
                firstTimestamp: { type: 'string' },
                secondStatement: { type: 'string' },
                secondSpeaker: { type: 'string' },
                secondTimestamp: { type: 'string' },
                explanation: { type: 'string' },
                distinctionType: {
                  type: 'string',
                  enum: [
                    'Potential Contradiction',
                    'Difference in Perspective',
                    'Missing Context',
                    'Unresolved Factual Question',
                  ],
                },
                confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                confidenceReason: { type: 'string' },
              },
              required: [
                'title',
                'firstStatement',
                'firstSpeaker',
                'firstTimestamp',
                'secondStatement',
                'secondSpeaker',
                'secondTimestamp',
                'explanation',
                'distinctionType',
                'confidence',
                'confidenceReason',
              ],
            },
          },
          insights: {
            type: 'object',
            properties: {
              executiveSummary: { type: 'string' },
              caseOverview: { type: 'string' },
              importantStatements: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    text: { type: 'string' },
                    quote: { type: 'string' },
                    timestamp: { type: 'string' },
                    confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                    confidenceReason: { type: 'string' },
                  },
                  required: ['text', 'quote', 'timestamp', 'confidence', 'confidenceReason'],
                },
              },
              keyParticipants: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    roleNote: { type: 'string' },
                    evidenceTimestamp: { type: 'string' },
                  },
                  required: ['label', 'roleNote', 'evidenceTimestamp'],
                },
              },
              importantDates: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    dateText: { type: 'string' },
                    context: { type: 'string' },
                    timestamp: { type: 'string' },
                  },
                  required: ['dateText', 'context', 'timestamp'],
                },
              },
              unansweredQuestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    text: { type: 'string' },
                    quote: { type: 'string' },
                    timestamp: { type: 'string' },
                    confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                    confidenceReason: { type: 'string' },
                  },
                  required: ['text', 'quote', 'timestamp', 'confidence', 'confidenceReason'],
                },
              },
              potentialReviewConcerns: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    text: { type: 'string' },
                    quote: { type: 'string' },
                    timestamp: { type: 'string' },
                    confidence: { type: 'string', enum: ['High', 'Medium', 'Low'] },
                    confidenceReason: { type: 'string' },
                  },
                  required: ['text', 'quote', 'timestamp', 'confidence', 'confidenceReason'],
                },
              },
              suggestedHumanReviewAreas: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: [
              'executiveSummary',
              'caseOverview',
              'importantStatements',
              'keyParticipants',
              'importantDates',
              'unansweredQuestions',
              'potentialReviewConcerns',
              'suggestedHumanReviewAreas',
            ],
          },
        },
        required: ['entities', 'evidence', 'contradictions', 'insights'],
      },
    },
  });

  return safeParseJson<LegalAnalysisBundleOutput>(interaction.output_text, {
    entities: [],
    evidence: [],
    contradictions: [],
    insights: {
      executiveSummary: 'Not found in transcript.',
      caseOverview: 'Not found in transcript.',
      importantStatements: [],
      keyParticipants: [],
      importantDates: [],
      unansweredQuestions: [],
      potentialReviewConcerns: [],
      suggestedHumanReviewAreas: ['Manual transcript verification recommended.'],
    },
  });
}

export async function generateSyntheticSampleAudio(): Promise<{ wavBuffer: Buffer; filename: string; scriptSummary: string }> {
  const audioAi = getAudioAiClient();

  const interaction = await audioAi.interactions.create({
    model: TTS_DEMO_MODEL,
    input: [
      {
        type: 'text',
        text: 'Presiding Officer: This is a fictional demonstration recording for Case CV-2026-8841 regarding a delayed warehouse refrigeration delivery between Northstar Cold Logistics and Harborline Foods. Counsel, please address Exhibit A, the signed delivery schedule dated March 14, 2026.',
        annotations: [
          {
            type: 'speech_metadata',
            speaker: 'Officer',
            style: 'Calm, measured courtroom moderator',
          },
        ],
      },
      {
        type: 'text',
        text: 'Counsel: Thank you. Under Section 4.2 of the Master Supply Agreement valued at $184,500, delivery was scheduled for March 20, 2026. The witness previously stated the cooling unit passed inspection on March 18.',
        annotations: [
          {
            type: 'speech_metadata',
            speaker: 'Counsel',
            style: 'Clear, articulate legal counsel',
          },
        ],
      },
      {
        type: 'text',
        text: 'Witness: Wait, I need to clarify that point. The temperature sensor log from March 19 showed a variance of 4 degrees, and I never signed the March 18 final acceptance certificate. I only signed the preliminary intake form.',
        annotations: [
          {
            type: 'speech_metadata',
            speaker: 'Witness',
            style: 'Thoughtful, slightly hesitant witness testimony',
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: {
        speakers: [
          { speaker: 'Officer', voice: 'Charon' },
          { speaker: 'Counsel', voice: 'Kore' },
          { speaker: 'Witness', voice: 'Puck' },
        ],
      },
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('Speech synthesis did not return audio data.');
  }
  return {
    wavBuffer: Buffer.from(audio.data, 'base64'),
    filename: 'synthetic_demo_hearing_cv_2026_8841.wav',
    scriptSummary:
      'Synthetic 3-speaker fictional hearing excerpt discussing a supply agreement ($184,500), Exhibit A, March 14/18/19/20 dates, and a disputed acceptance signature.',
  };
}
