import {
  SttResponseSchema,
  type MinutesTranscriptReliability,
  type SttResponse,
} from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';

export const ALLOWED_AUDIO_MIME_TYPES = new Set([
  'audio/webm',
  'audio/webm;codecs=opus',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'audio/mpeg',
  'audio/m4a',
  'audio/flac',
]);

export const MAX_ENGLISH_AUDIO_BYTES = 10 * 1024 * 1024; // ~95s compressed audio cap
export const MAX_TAMIL_AUDIO_BYTES = 3 * 1024 * 1024; // ~10–20s Tamil clip cap

export interface SttAudioInput {
  buffer: Buffer;
  mimeType: string;
  originalName: string;
}

export interface MixedSttResult {
  text: string;
  reliability: MinutesTranscriptReliability;
  reliabilityNote: string | null;
  discardedHallucinationSegments: number;
  provider: 'groq' | 'mock';
  mode: 'live' | 'mock';
  demoLabel: string | null;
  audioDiscarded: true;
}

export interface SttService {
  readonly mode: 'live' | 'mock';
  transcribeEnglish(audio: SttAudioInput): Promise<SttResponse>;
  transcribeTamil(audio: SttAudioInput): Promise<SttResponse>;
  transcribeMixed(audio: SttAudioInput): Promise<MixedSttResult>;
}

const KNOWN_SILENCE_HALLUCINATIONS = [
  'thank you for watching',
  'thanks for watching',
  'please subscribe',
  'subtitles by',
  'amara.org',
  'like and subscribe',
  'you',
  'bye.',
  'bye',
];

export interface WhisperVerboseSegment {
  text?: string;
  avg_logprob?: number;
  no_speech_prob?: number;
  compression_ratio?: number;
}

function isRepetitiveLoop(text: string): boolean {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  // Keep very short genuine Tanglish utterances from nervous speakers intact.
  if (words.length < 8) return false;
  const counts = new Map<string, number>();
  for (const w of words) {
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  const maxFreq = Math.max(...counts.values());
  const uniqueRatio = counts.size / words.length;
  return maxFreq / words.length >= 0.6 || uniqueRatio <= 0.35;
}

/**
 * Pure helper exported for unit testing: filters likely Whisper silence/loop hallucinations
 * and computes transcript reliability from verbose_json metrics.
 */
export function assessMixedWhisperTranscript(raw: {
  text?: string;
  segments?: WhisperVerboseSegment[];
}): {
  text: string;
  reliability: MinutesTranscriptReliability;
  reliabilityNote: string | null;
  discardedHallucinationSegments: number;
} {
  const segments = Array.isArray(raw.segments) ? raw.segments : [];
  let discarded = 0;
  let lowConfidenceCount = 0;
  const keptTexts: string[] = [];

  if (segments.length > 0) {
    for (const seg of segments) {
      const segText = typeof seg.text === 'string' ? seg.text.trim() : '';
      const lower = segText.toLowerCase().replace(/[.!,?]+$/g, '').trim();
      const noSpeech = typeof seg.no_speech_prob === 'number' ? seg.no_speech_prob : 0;
      const avgLogprob = typeof seg.avg_logprob === 'number' ? seg.avg_logprob : 0;
      const compression = typeof seg.compression_ratio === 'number' ? seg.compression_ratio : 1;

      if (!segText || noSpeech > 0.75) {
        discarded += 1;
        continue;
      }
      if (
        KNOWN_SILENCE_HALLUCINATIONS.includes(lower) &&
        (noSpeech > 0.35 || avgLogprob < -0.9)
      ) {
        discarded += 1;
        continue;
      }
      if (compression > 2.4 || isRepetitiveLoop(segText)) {
        discarded += 1;
        continue;
      }
      if (avgLogprob < -0.8 || noSpeech > 0.5) {
        lowConfidenceCount += 1;
      }
      keptTexts.push(segText);
    }
  } else if (typeof raw.text === 'string' && raw.text.trim()) {
    const trimmed = raw.text.trim();
    const lower = trimmed.toLowerCase().replace(/[.!,?]+$/g, '').trim();
    if (KNOWN_SILENCE_HALLUCINATIONS.includes(lower) || isRepetitiveLoop(trimmed)) {
      discarded += 1;
    } else {
      keptTexts.push(trimmed);
    }
  }

  const combined = keptTexts.join(' ').trim();
  const hasTamil = /[\u0B80-\u0BFF]/.test(combined);
  const hasLatin = /[A-Za-z]/.test(combined);

  if (!combined) {
    return {
      text: '',
      reliability: 'low',
      reliabilityNote:
        'Transcript may be unreliable: audio was too quiet or unclear to capture reliably.',
      discardedHallucinationSegments: discarded,
    };
  }

  if (lowConfidenceCount > 0 || (segments.length > 0 && discarded / segments.length >= 0.4)) {
    return {
      text: combined,
      reliability: hasTamil && hasLatin ? 'mixed_uncertain' : 'low',
      reliabilityNote:
        hasTamil && hasLatin
          ? 'Transcript may be unreliable: mixed Tamil and English audio had low confidence on parts of this clip.'
          : 'Transcript may be unreliable: background noise or unclear speech reduced confidence.',
      discardedHallucinationSegments: discarded,
    };
  }

  if (hasTamil && hasLatin) {
    return {
      text: combined,
      reliability: 'mixed_uncertain',
      reliabilityNote:
        'Mixed Tamil and English detected — some words or phrases may be paraphrased or approximate.',
      discardedHallucinationSegments: discarded,
    };
  }

  return {
    text: combined,
    reliability: 'ok',
    reliabilityNote: null,
    discardedHallucinationSegments: discarded,
  };
}

async function callGroqWhisperMixed(options: {
  apiKey: string;
  audio: SttAudioInput;
}): Promise<{
  text: string;
  reliability: MinutesTranscriptReliability;
  reliabilityNote: string | null;
  discardedHallucinationSegments: number;
}> {
  const form = new FormData();
  const safeName = options.audio.originalName || 'minutes-chunk.webm';
  const arrayBuffer = options.audio.buffer.buffer.slice(
    options.audio.buffer.byteOffset,
    options.audio.buffer.byteOffset + options.audio.buffer.byteLength,
  ) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], {
    type: normalizeMimeType(options.audio.mimeType) || 'audio/webm',
  });
  form.append('file', blob, safeName);
  form.append('model', 'whisper-large-v3');
  // Omit fixed language so Whisper auto-detects Tamil + English code-switching.
  form.append(
    'prompt',
    'Engineering study circle discussion in English and Tamil (Tanglish). Terms may include voltage, current, resistance, circuit, algorithm, loop, matrix, force.',
  );
  form.append('response_format', 'verbose_json');

  const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${options.apiKey}` },
    body: form,
  });

  if (!response.ok) {
    throw new Error(`Groq mixed STT failed with HTTP ${response.status}`);
  }

  const json = (await response.json()) as {
    text?: string;
    segments?: WhisperVerboseSegment[];
  };
  return assessMixedWhisperTranscript(json);
}

export function normalizeMimeType(mimeType: string): string {
  return mimeType.trim().toLowerCase().split(';')[0]?.trim() ?? '';
}

export function isAllowedAudioMime(mimeType: string): boolean {
  const full = mimeType.trim().toLowerCase();
  const base = normalizeMimeType(mimeType);
  return ALLOWED_AUDIO_MIME_TYPES.has(full) || ALLOWED_AUDIO_MIME_TYPES.has(base);
}

async function callGroqWhisper(options: {
  apiKey: string;
  model: 'whisper-large-v3-turbo' | 'whisper-large-v3';
  language: 'en' | 'ta';
  audio: SttAudioInput;
}): Promise<string> {
  const form = new FormData();
  const safeName = options.audio.originalName || `clip.${options.language}.webm`;
  const arrayBuffer = options.audio.buffer.buffer.slice(
    options.audio.buffer.byteOffset,
    options.audio.buffer.byteOffset + options.audio.buffer.byteLength,
  ) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], { type: normalizeMimeType(options.audio.mimeType) || 'audio/webm' });
  form.append('file', blob, safeName);
  form.append('model', options.model);
  form.append('language', options.language);
  form.append('response_format', 'json');

  const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${options.apiKey}` },
    body: form,
  });

  if (!response.ok) {
    throw new Error(`Groq STT failed with HTTP ${response.status}`);
  }

  const json = (await response.json()) as { text?: unknown };
  return typeof json.text === 'string' ? json.text.trim() : '';
}

async function callBhashiniTamil(options: {
  userId: string;
  apiKey: string;
  audio: SttAudioInput;
}): Promise<string> {
  const response = await fetch(
    'https://dhruva-api.bhashini.gov.in/services/inference/pipeline',
    {
      method: 'POST',
      headers: {
        Authorization: options.apiKey,
        'userID': options.userId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        pipelineTasks: [
          {
            taskType: 'asr',
            config: {
              language: { sourceLanguage: 'ta' },
              audioFormat: normalizeMimeType(options.audio.mimeType).replace('audio/', '') || 'webm',
            },
          },
        ],
        inputData: {
          audio: [{ audioContent: options.audio.buffer.toString('base64') }],
        },
      }),
    },
  );
  if (!response.ok) {
    throw new Error(`Bhashini STT failed with HTTP ${response.status}`);
  }
  const json = (await response.json()) as {
    pipelineResponse?: { output?: { source?: string }[] }[];
  };
  return json.pipelineResponse?.[0]?.output?.[0]?.source?.trim() ?? '';
}

export function createSttService(appEnv: AppEnv): SttService {
  const hasGroq = Boolean(appEnv.GROQ_API_KEY);
  const hasBhashini = Boolean(appEnv.BHASHINI_USER_ID && appEnv.BHASHINI_API_KEY);

  return {
    mode: hasGroq || hasBhashini ? 'live' : 'mock',

    async transcribeEnglish(audio): Promise<SttResponse> {
      if (!hasGroq) {
        return SttResponseSchema.parse({
          text: 'The main idea of this concept is how voltage and current relate in a simple circuit.',
          language: 'en',
          provider: 'mock',
          mode: 'mock',
          demoLabel: 'Demo response',
          audioDiscarded: true,
        });
      }

      const text = await callGroqWhisper({
        apiKey: appEnv.GROQ_API_KEY!,
        model: 'whisper-large-v3-turbo',
        language: 'en',
        audio,
      });

      return SttResponseSchema.parse({
        text,
        language: 'en',
        provider: 'groq',
        mode: 'live',
        demoLabel: null,
        audioDiscarded: true,
      });
    },

    async transcribeTamil(audio): Promise<SttResponse> {
      if (hasGroq) {
        try {
          const text = await callGroqWhisper({
            apiKey: appEnv.GROQ_API_KEY!,
            model: 'whisper-large-v3',
            language: 'ta',
            audio,
          });
          return SttResponseSchema.parse({
            text,
            language: 'ta',
            provider: 'groq',
            mode: 'live',
            demoLabel: null,
            audioDiscarded: true,
          });
        } catch {
          // Fall through to Bhashini if configured, else mock.
        }
      }

      if (hasBhashini) {
        try {
          const text = await callBhashiniTamil({
            userId: appEnv.BHASHINI_USER_ID!,
            apiKey: appEnv.BHASHINI_API_KEY!,
            audio,
          });
          return SttResponseSchema.parse({
            text,
            language: 'ta',
            provider: 'bhashini',
            mode: 'live',
            demoLabel: null,
            audioDiscarded: true,
          });
        } catch {
          // Fall through to labelled mock response.
        }
      }

      return SttResponseSchema.parse({
        text: 'மின்னழுத்தம் அதிகமானால் மின்னோட்டமும் அதிகரிக்கும், ஆனா மின்தடை அதிகமா இருந்தா குறையும்.',
        language: 'ta',
        provider: 'mock',
        mode: 'mock',
        demoLabel: 'Demo response',
        audioDiscarded: true,
      });
    },

    async transcribeMixed(audio): Promise<MixedSttResult> {
      if (!hasGroq) {
        return {
          text: "We talked about Ohm's law — மின்னழுத்தம் அதிகமானால் current increases when resistance is constant.",
          reliability: 'mixed_uncertain',
          reliabilityNote:
            'Demo response: mixed Tamil and English sample — some words may be approximate.',
          discardedHallucinationSegments: 0,
          provider: 'mock',
          mode: 'mock',
          demoLabel: 'Demo response',
          audioDiscarded: true,
        };
      }

      const assessed = await callGroqWhisperMixed({
        apiKey: appEnv.GROQ_API_KEY!,
        audio,
      });

      return {
        ...assessed,
        provider: 'groq',
        mode: 'live',
        demoLabel: null,
        audioDiscarded: true,
      };
    },
  };
}
