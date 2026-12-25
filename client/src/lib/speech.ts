import type { TranscriptEntry } from '@thunivu/shared';

export function canUseSpeechSynthesis(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speakEnglish(text: string, onEnd?: () => void): boolean {
  if (!canUseSpeechSynthesis()) return false;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text.replace(/…/g, ''));
  utterance.lang = 'en-IN';
  utterance.rate = 0.94;
  if (onEnd) {
    utterance.onend = onEnd;
    utterance.onerror = onEnd;
  }
  window.speechSynthesis.speak(utterance);
  return true;
}

export function cancelSpeech(): void {
  if (canUseSpeechSynthesis()) {
    window.speechSynthesis.cancel();
  }
}

/**
 * Pure helper: replaces an existing transcript entry in place when `turnId` matches
 * so finalized Whisper STT replaces interim browser captions without duplicates.
 */
export function mergeTranscriptEntry(
  entries: TranscriptEntry[],
  incoming: TranscriptEntry,
): TranscriptEntry[] {
  if (incoming.turnId) {
    const idx = entries.findIndex((item) => item.turnId === incoming.turnId);
    if (idx !== -1) {
      const next = [...entries];
      next[idx] = {
        ...next[idx]!,
        text: incoming.text,
        isInterim: incoming.isInterim,
      };
      return next;
    }
  }
  return [...entries, incoming];
}
