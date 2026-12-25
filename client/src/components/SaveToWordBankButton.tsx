import { useState } from 'react';
import { Bookmark, Check } from 'lucide-react';
import type { WordBankSource } from '@thunivu/shared';
import { apiRequest } from '../lib/api.js';
import { useAuth } from '../lib/auth.js';

interface SaveToWordBankButtonProps {
  term: string;
  subjectCode?: string;
  source: WordBankSource;
  tamilHint?: string;
  definition?: string;
  hidden?: boolean;
}

export function SaveToWordBankButton({
  term,
  subjectCode = 'EE3251',
  source,
  tamilHint = '',
  definition = '',
  hidden = false,
}: SaveToWordBankButtonProps) {
  const { user } = useAuth();
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  // Gracefully hide when unauthenticated (e.g. /demo)
  if (!user || hidden) return null;

  async function handleSave() {
    if (saved || saving) return;
    setSaving(true);
    try {
      await apiRequest('/api/word-bank', {
        method: 'POST',
        body: {
          term,
          subjectCode,
          source,
          tamilHint,
          definition,
        },
      });
      setSaved(true);
    } catch {
      // Quietly ignore so we never interrupt speaking flow
    } finally {
      setSaving(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleSave()}
      disabled={saving || saved}
      title={saved ? 'Saved to Word Bank' : `Save "${term}" to Word Bank`}
      className="inline-flex min-h-7 items-center gap-1 rounded-full border border-line-strong bg-paper px-2 text-[11px] font-medium text-ink hover:border-teal disabled:opacity-80"
    >
      {saved ? (
        <>
          <Check className="h-3 w-3 text-teal" aria-hidden="true" />
          Saved
        </>
      ) : (
        <>
          <Bookmark className="h-3 w-3" aria-hidden="true" />
          Save
        </>
      )}
    </button>
  );
}
