import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Plus,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  SEEDED_SUBJECTS,
  WordBankItemSchema,
  WordBankListResponseSchema,
  type WordBankItem,
} from '@thunivu/shared';
import { Button } from '../components/ui/Button.js';
import { Checkbox } from '../components/ui/Checkbox.js';
import { Input } from '../components/ui/Input.js';
import { Select } from '../components/ui/Select.js';
import { apiRequest, ApiRequestError } from '../lib/api.js';
import { useAuth } from '../lib/auth.js';
import { useI18n } from '../lib/i18n.js';
import {
  clearOfflineWordBank,
  isOfflineWordBankEnabled,
  readOfflineWordBank,
  saveOfflineWordBank,
  setOfflineWordBankEnabled,
} from '../lib/offlineWordBank.js';
import { canUseSpeechSynthesis, speakEnglish } from '../lib/speech.js';

export function WordBankPage() {
  const { user, loading: authLoading } = useAuth();
  const { t } = useI18n();
  const [items, setItems] = useState<WordBankItem[]>([]);
  const [demoNotice, setDemoNotice] = useState<string | null>(null);
  const [offlineEnabled, setOfflineEnabled] = useState<boolean>(() => isOfflineWordBankEnabled());
  const [showingOfflineCopy, setShowingOfflineCopy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [subjectFilter, setSubjectFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [hideTamil, setHideTamil] = useState(false);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newTerm, setNewTerm] = useState('');
  const [newSubject, setNewSubject] = useState('EE3251');
  const [newDef, setNewDef] = useState('');
  const [newTamil, setNewTamil] = useState('');
  const [newExample, setNewExample] = useState('');
  const [saving, setSaving] = useState(false);

  const [listRef] = useAutoAnimate<HTMLUListElement>();
  const speechOk = canUseSpeechSynthesis();

  async function fetchWords() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (subjectFilter !== 'ALL') params.set('subject', subjectFilter);
      if (search.trim()) params.set('q', search.trim());
      const query = params.toString() ? `?${params.toString()}` : '';
      const raw = await apiRequest<unknown>(`/api/word-bank${query}`);
      const parsed = WordBankListResponseSchema.parse(raw);
      setItems(parsed.items);
      setDemoNotice(parsed.demoNotice);
      setShowingOfflineCopy(false);
      if (isOfflineWordBankEnabled() && subjectFilter === 'ALL' && !search.trim()) {
        await saveOfflineWordBank(parsed.items);
      }
    } catch (err) {
      if (isOfflineWordBankEnabled()) {
        const cached = await readOfflineWordBank();
        if (cached.length > 0) {
          const filtered = cached.filter((item) => {
            if (subjectFilter !== 'ALL' && item.subjectCode !== subjectFilter) return false;
            if (search.trim()) {
              const q = search.trim().toLowerCase();
              return (
                item.term.toLowerCase().includes(q) ||
                item.definition.toLowerCase().includes(q) ||
                item.tamilHint.toLowerCase().includes(q)
              );
            }
            return true;
          });
          setItems(filtered);
          setShowingOfflineCopy(true);
          setError(null);
          return;
        }
      }
      setError(err instanceof ApiRequestError ? err.message : 'Unable to load your word bank.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!user) return;
    void fetchWords();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, subjectFilter, search]);

  async function handleAddWord(event: FormEvent) {
    event.preventDefault();
    if (!newTerm.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const raw = await apiRequest<unknown>('/api/word-bank', {
        method: 'POST',
        body: {
          term: newTerm.trim(),
          subjectCode: newSubject,
          definition: newDef.trim(),
          tamilHint: newTamil.trim(),
          exampleSentence: newExample.trim(),
          source: 'manual',
        },
      });
      const created = WordBankItemSchema.parse(raw);
      setItems((prev) => [created, ...prev.filter((i) => i.id !== created.id)]);
      setNewTerm('');
      setNewDef('');
      setNewTamil('');
      setNewExample('');
      setShowAddForm(false);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not save that term.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleMastered(item: WordBankItem) {
    try {
      const raw = await apiRequest<unknown>(`/api/word-bank/${item.id}`, {
        method: 'PATCH',
        body: { mastered: !item.mastered },
      });
      const updated = WordBankItemSchema.parse(raw);
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
    } catch {
      setError('Could not update that term right now.');
    }
  }

  async function deleteItem(id: string) {
    try {
      await apiRequest(`/api/word-bank/${id}`, { method: 'DELETE' });
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch {
      setError('Could not delete that term.');
    }
  }

  if (authLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-ink-muted" role="status">
        Loading your word bank…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-2xl border border-line bg-surface p-6 text-center">
          <h1 className="text-xl font-bold text-teal-deep">My Word Bank</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Sign in to save technical vocabulary from circles, Dr. Arivu vivas, and the Tamil
            Scaffolder.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Link
              to="/login"
              className="inline-flex min-h-11 items-center rounded-full bg-teal px-5 text-xs font-semibold text-on-teal"
            >
              Sign in
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-teal">Private study notebook · Only visible to you</p>
          <h1 className="mt-1 text-2xl font-bold text-teal-deep sm:text-3xl">My Word Bank</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setHideTamil((v) => !v)}
            aria-pressed={hideTamil}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line-strong bg-surface px-4 text-xs font-semibold text-ink hover:border-teal"
          >
            {hideTamil ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            {hideTamil ? 'Show Tamil' : 'Hide Tamil'}
          </button>
          <Button onClick={() => setShowAddForm((v) => !v)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add term
          </Button>
        </div>
      </div>

      {demoNotice && (
        <div className="rounded-xl border border-amber/60 bg-amber-soft px-4 py-2.5 text-xs text-ink">
          <strong className="font-semibold">Demo response:</strong>{' '}
          {demoNotice.replace(/^Demo response:\s*/i, '')}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-brick/50 bg-surface px-4 py-3 text-xs text-brick" role="alert">
          {error}
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={(e) => void handleAddWord(e)}
          className="grid grid-cols-1 gap-3 rounded-2xl border border-teal/40 bg-surface p-5 sm:grid-cols-2"
        >
          <Input
            label="Technical term"
            placeholder="Enter technical term"
            value={newTerm}
            onChange={(e) => setNewTerm(e.target.value)}
            required
          />
          <Select
            label="Subject"
            value={newSubject}
            onValueChange={setNewSubject}
            options={SEEDED_SUBJECTS.map((s) => ({
              value: s.code,
              label: `${s.code} — ${s.shortName}`,
            }))}
            triggerClassName="bg-paper"
          />
          <Input
            label="Short definition (optional)"
            placeholder="Enter a brief definition"
            value={newDef}
            onChange={(e) => setNewDef(e.target.value)}
          />
          <Input
            label="Tamil cue (optional)"
            placeholder="Enter Tamil cue"
            value={newTamil}
            onChange={(e) => setNewTamil(e.target.value)}
          />
          <div className="sm:col-span-2">
            <Input
              label="My example sentence (optional)"
              placeholder="Write your own example sentence"
              value={newExample}
              onChange={(e) => setNewExample(e.target.value)}
            />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save to Word Bank'}
            </Button>
            <Button variant="outline" onClick={() => setShowAddForm(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {/* Opt-in offline IndexedDB cache (wiped automatically on sign out) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-4 py-3 text-xs">
        <Checkbox
          checked={offlineEnabled}
          onCheckedChange={(checked) => {
            setOfflineEnabled(checked);
            if (checked) {
              setOfflineWordBankEnabled(true);
              void saveOfflineWordBank(items);
            } else {
              void clearOfflineWordBank();
              setShowingOfflineCopy(false);
            }
          }}
        >
          <span className="block font-semibold text-ink">Save Word Bank for offline revision</span>
          <span className="block text-ink-muted">
            Opt-in local device copy (never cached by the service worker). Automatically wiped when you sign out.
          </span>
        </Checkbox>
        {showingOfflineCopy && (
          <span className="rounded-full bg-amber px-2.5 py-1 text-[11px] font-semibold text-on-amber">
            Showing offline saved copy
          </span>
        )}
      </div>

      {/* Search & Subject filter chips */}
      <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search terms, definitions, or Tamil hints…"
            aria-label="Search word bank"
            className="min-h-11 w-full rounded-lg border border-line-strong bg-paper py-2 pr-3 pl-10 text-sm text-ink placeholder:text-ink-muted focus:border-teal"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {['ALL', ...SEEDED_SUBJECTS.map((s) => s.code)].map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setSubjectFilter(code)}
              aria-pressed={subjectFilter === code}
              className={`inline-flex min-h-9 items-center rounded-full border px-3.5 text-xs font-semibold ${
                subjectFilter === code
                  ? 'border-teal bg-teal text-on-teal'
                  : 'border-line bg-paper text-ink hover:border-teal'
              }`}
            >
              {code === 'ALL' ? 'All subjects' : code}
            </button>
          ))}
        </div>
      </div>

      {/* Word Bank list */}
      {loading ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-sm text-ink-muted" role="status">
          Loading saved terms…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center">
          <p className="text-sm font-semibold text-teal-deep">{t('empty.wordBank')}</p>
          <p className="mt-1 text-xs text-ink-muted">
            Save technical terms from the Scaffolder, feedback scorecards, or Dr. Arivu vivas — or
            add one yourself above.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button onClick={() => setShowAddForm(true)}>Add your first term</Button>
            <Link
              to="/warmup"
              className="inline-flex min-h-11 items-center rounded-full border border-teal px-4 text-xs font-semibold text-teal-deep hover:bg-paper"
            >
              Try 60-second warm-up
            </Link>
          </div>
        </div>
      ) : (
        <ul ref={listRef} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-line bg-surface p-4"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-teal-deep">{item.term}</h2>
                    <p className="text-[11px] font-medium text-ink-muted">
                      {item.subjectCode} · from {item.source}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {speechOk && (
                      <button
                        type="button"
                        onClick={() => speakEnglish(item.term)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line px-2.5 text-xs font-medium text-ink hover:border-teal"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Hear it
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void toggleMastered(item)}
                      aria-pressed={item.mastered}
                      className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-2.5 text-xs font-semibold ${
                        item.mastered
                          ? 'border-teal bg-paper text-teal-deep'
                          : 'border-line bg-paper text-ink-muted hover:border-teal'
                      }`}
                    >
                      {item.mastered ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-teal" aria-hidden="true" />
                      ) : (
                        <Circle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {item.mastered ? 'Mastered' : 'Learning'}
                    </button>
                  </div>
                </div>

                {item.definition && <p className="text-xs leading-relaxed text-ink">{item.definition}</p>}
                {!hideTamil && item.tamilHint && (
                  <p
                    lang="ta"
                    style={{ fontFamily: 'var(--font-tamil)' }}
                    className="rounded-lg border border-line bg-paper px-2.5 py-1.5 text-xs text-ink"
                  >
                    {item.tamilHint}
                  </p>
                )}
                {item.exampleSentence && (
                  <p className="text-xs italic text-ink-muted">“{item.exampleSentence}”</p>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void deleteItem(item.id)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line px-3 text-xs font-medium text-brick hover:border-brick/50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
