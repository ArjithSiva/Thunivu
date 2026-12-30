import { useAutoAnimate } from '@formkit/auto-animate/react';
import { motion } from 'motion/react';
import { AlertTriangle, FileText, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { MinutesSummaryPublic } from '@thunivu/shared';
import { SaveToWordBankButton } from './SaveToWordBankButton.js';
import { Button } from './ui/Button.js';

interface MinutesSummaryCardProps {
  summary: MinutesSummaryPublic;
  onDelete?: (id: string) => Promise<void> | void;
  deleting?: boolean;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

/**
 * Option A post-session Minutes Box summary card.
 * Warm paper/surface aesthetic, zero scores/rankings/streaks, zero dots/edge strips.
 */
export function MinutesSummaryCard({
  summary,
  onDelete,
  deleting = false,
}: MinutesSummaryCardProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [topicsRef] = useAutoAnimate<HTMLUListElement>();
  const [phrasesRef] = useAutoAnimate<HTMLUListElement>();
  const [wordsRef] = useAutoAnimate<HTMLUListElement>();

  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-4 rounded-2xl border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="inline-flex items-center gap-2 text-base font-bold text-teal-deep">
              <FileText className="h-4 w-4 text-teal" aria-hidden="true" />
              Minutes Box summary
            </h3>
            {summary.demoLabel && (
              <span className="rounded-full bg-amber px-2.5 py-0.5 text-[11px] font-semibold text-on-amber">
                {summary.demoLabel}
              </span>
            )}
            {summary.isPartial && (
              <span className="rounded-full border border-line-strong bg-paper px-2.5 py-0.5 text-[11px] font-medium text-ink">
                Partial note
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            {summary.subjectCode} · {summary.topic} · Kept until {formatDate(summary.expiresAt)}
          </p>
        </div>

        {onDelete && (
          <button
            type="button"
            onClick={() => setConfirmDelete((v) => !v)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-brick/50 px-3 text-xs font-semibold text-brick hover:bg-paper"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete summary
          </button>
        )}
      </div>

      {confirmDelete && onDelete && (
        <div
          role="alertdialog"
          aria-label="Confirm deleting Minutes Box summary"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brick/40 bg-paper px-4 py-3 text-xs"
        >
          <span className="text-ink">
            Delete only your copy of this summary? Other participants’ copies are not affected.
          </span>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={deleting}
              onClick={() => void onDelete(summary.id)}
            >
              {deleting ? 'Deleting…' : 'Confirm delete'}
            </Button>
          </div>
        </div>
      )}

      {summary.transcriptReliability !== 'ok' && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-amber/70 bg-amber-soft px-3.5 py-2.5 text-xs text-ink"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ink" aria-hidden="true" />
          <p>
            <strong className="font-semibold">Transcript may be unreliable:</strong>{' '}
            {summary.reliabilityNote ??
              'Some parts of the audio were unclear or mixed Tamil and English. No quotes have been fabricated.'}
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2 rounded-xl border border-line bg-paper p-3.5">
          <h4 className="text-xs font-bold uppercase tracking-wide text-teal-deep">
            Topics discussed
          </h4>
          <ul ref={topicsRef} className="space-y-1.5 text-xs text-ink">
            {summary.topicsDiscussed.map((topic, idx) => (
              <li key={`${topic}-${idx}`}>{topic}</li>
            ))}
          </ul>
        </div>

        <div className="space-y-2 rounded-xl border border-line bg-paper p-3.5">
          <h4 className="text-xs font-bold uppercase tracking-wide text-teal-deep">
            Useful phrases
          </h4>
          <ul ref={phrasesRef} className="space-y-1.5 text-xs text-ink">
            {summary.usefulPhrases.length > 0 ? (
              summary.usefulPhrases.map((phrase, idx) => (
                <li key={`${phrase}-${idx}`}>{phrase}</li>
              ))
            ) : (
              <li className="text-ink-muted">No clear phrases captured this time.</li>
            )}
          </ul>
        </div>
      </div>

      {summary.newWords.length > 0 && (
        <div className="space-y-2 rounded-xl border border-line bg-paper p-3.5">
          <h4 className="text-xs font-bold uppercase tracking-wide text-teal-deep">
            New words for your Word Bank
          </h4>
          <ul ref={wordsRef} className="flex flex-wrap gap-2">
            {summary.newWords.map((w, idx) => (
              <li
                key={`${w.term}-${idx}`}
                className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-line-strong bg-surface px-3 py-1 text-xs text-ink"
              >
                <span className="font-semibold">{w.term}</span>
                {w.tamilHint && (
                  <span
                    lang="ta"
                    className="text-ink-muted"
                    style={{ fontFamily: 'var(--font-tamil)' }}
                  >
                    {w.tamilHint}
                  </span>
                )}
                <SaveToWordBankButton
                  term={w.term}
                  subjectCode={summary.subjectCode}
                  tamilHint={w.tamilHint}
                  definition={w.context}
                  source="minutes"
                />
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-xl border border-teal/40 bg-paper px-4 py-3 text-xs">
        <p className="font-bold text-teal-deep">One next practice step</p>
        <p className="mt-1 text-ink">{summary.nextPracticeStep}</p>
      </div>
    </motion.article>
  );
}
