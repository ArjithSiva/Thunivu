import { SttResponseSchema, type SttResponse } from '@thunivu/shared';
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

export interface SttService {
  readonly mode: 'live' | 'mock';
  transcribeEnglish(audio: SttAudioInput): Promise<SttResponse>;
  transcribeTamil(audio: SttAudioInput): Promise<SttResponse>;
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
  };
}
