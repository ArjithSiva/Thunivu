import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { AlertTriangle, Calendar, Download, FileText, QrCode as QrCodeIcon, ShieldCheck, Trash2, Upload } from 'lucide-react';
import {
  CsvImportResultSchema,
  FacultyAnalyticsResponseSchema,
  FacultyGroupSummaryListResponseSchema,
  LogoUploadResponseSchema,
  SEEDED_SUBJECTS,
  SyllabusResponseSchema,
  type CsvImportResult,
  type FacultyAnalyticsResponse,
  type FacultyGroupSummaryPublic,
  type LogoUploadResponse,
  type ScheduledSession,
} from '@thunivu/shared';
import { QrCode } from '../components/QrCode.js';
import { Button } from '../components/ui/Button.js';
import { Input } from '../components/ui/Input.js';
import { Select } from '../components/ui/Select.js';
import { apiRequest, ApiRequestError, ensureCsrfToken } from '../lib/api.js';
import { useAuth } from '../lib/auth.js';

type Tab = 'overview' | 'syllabus' | 'schedule';

const SAMPLE_CSV = [
  'subjectCode,unitNumber,unitTitle,topicTitle,topicSummary,glossaryTerms',
  'EE3251,2,Network Theorems,Thevenin Theorem,Equivalent voltage source and resistance,thevenin;equivalent resistance;load',
].join('\n');

export function FacultyPage() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('overview');

  const [analytics, setAnalytics] = useState<FacultyAnalyticsResponse | null>(null);
  const [groupSummaries, setGroupSummaries] = useState<FacultyGroupSummaryPublic[]>([]);
  const [startingTalkRoomId, setStartingTalkRoomId] = useState<string | null>(null);
  const [subjectFilter, setSubjectFilter] = useState('');
  const [scheduled, setScheduled] = useState<ScheduledSession[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // CSV Import
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvResult, setCsvResult] = useState<CsvImportResult | null>(null);
  const [importing, setImporting] = useState(false);

  // Add Speaking Prompt / Viva Question
  const [formSubject, setFormSubject] = useState('EE3251');
  const [formLevel, setFormLevel] = useState<1 | 2 | 3>(1);
  const [promptText, setPromptText] = useState('');
  const [promptKeyPoints, setPromptKeyPoints] = useState('V = I * R; current protection');
  const [vivaText, setVivaText] = useState('');
  const [vivaKeyPoints, setVivaKeyPoints] = useState('current becomes half; inverse relation');

  // Schedule Session
  const [schedTitle, setSchedTitle] = useState('');
  const [schedSubject, setSchedSubject] = useState('EE3251');
  const [schedStartsAt, setSchedStartsAt] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return d.toISOString().slice(0, 16);
  });
  const [schedDuration, setSchedDuration] = useState(30);
  const [schedHost, setSchedHost] = useState('Faculty Host');

  // College logo
  const [logoResp, setLogoResp] = useState<LogoUploadResponse | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [openQrId, setOpenQrId] = useState<string | null>(null);

  async function loadAnalytics(subject = subjectFilter) {
    try {
      const q = subject ? `?subject=${encodeURIComponent(subject)}` : '';
      const raw = await apiRequest<unknown>(`/api/faculty/analytics${q}`);
      setAnalytics(FacultyAnalyticsResponseSchema.parse(raw));
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to load analytics.');
    }
  }

  async function loadScheduled() {
    try {
      const raw = await apiRequest<unknown>('/api/syllabus');
      const parsed = SyllabusResponseSchema.parse(raw);
      setScheduled(parsed.scheduledSessions);
    } catch {
      // non-fatal
    }
  }

  async function loadGroupSummaries(subject = subjectFilter) {
    try {
      const q = subject ? `?subject=${encodeURIComponent(subject)}` : '';
      const raw = await apiRequest<unknown>(`/api/minutes/faculty-group${q}`);
      setGroupSummaries(FacultyGroupSummaryListResponseSchema.parse(raw).items);
    } catch {
      // non-fatal
    }
  }

  async function handleStartTalkRoom(s: ScheduledSession) {
    setError(null);
    setStartingTalkRoomId(s.id);
    try {
      const created = await apiRequest<{ roomId: string; joinCode: string }>('/api/rooms/private', {
        method: 'POST',
        body: {
          subjectCode: s.subjectCode,
          unitId: s.unitId,
          level: 1,
          scheduledSessionId: s.id,
        },
      });
      navigate(`/room/${created.roomId}`);
    } catch (err) {
      setError(
        err instanceof ApiRequestError ? err.message : 'Could not open this scheduled TalkRoom.',
      );
    } finally {
      setStartingTalkRoomId(null);
    }
  }

  useEffect(() => {
    if (!user || (user.role !== 'faculty' && user.role !== 'admin')) return;
    void loadAnalytics(subjectFilter);
    void loadScheduled();
    void loadGroupSummaries(subjectFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, subjectFilter]);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-ink-muted" role="status">
        Loading faculty workspace…
      </div>
    );
  }

  // Redirect students & guests cleanly to /dashboard
  if (!user || (user.role !== 'faculty' && user.role !== 'admin')) {
    return <Navigate to="/dashboard" replace />;
  }

  function downloadSampleCsv() {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'thunivu-syllabus-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCsvImport(event: FormEvent) {
    event.preventDefault();
    if (!csvFile) return;
    setError(null);
    setNotice(null);
    setImporting(true);
    try {
      const csrf = await ensureCsrfToken();
      const form = new FormData();
      form.append('file', csvFile);
      const res = await fetch('/api/faculty/syllabus/import-csv', {
        method: 'POST',
        credentials: 'include',
        headers: { 'x-csrf-token': csrf },
        body: form,
      });
      const json: unknown = await res.json();
      if (!res.ok) throw new Error('CSV import failed.');
      setCsvResult(CsvImportResultSchema.parse(json));
      setNotice('CSV import finished — review the row report below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to import CSV file.');
    } finally {
      setImporting(false);
    }
  }

  async function handleAddPrompt(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const subj = SEEDED_SUBJECTS.find((s) => s.code === formSubject) ?? SEEDED_SUBJECTS[0]!;
    const unit = subj.units[0]!;
    const topic = unit.topics[0]!;
    try {
      await apiRequest('/api/faculty/prompts', {
        method: 'POST',
        body: {
          subjectCode: subj.code,
          unitId: unit.id,
          topicId: topic.id,
          level: formLevel,
          promptText: promptText.trim(),
          referenceKeyPoints: promptKeyPoints.split(';').map((s) => s.trim()).filter(Boolean),
          clearReviewFlag: true,
        },
      });
      setPromptText('');
      setNotice('Speaking prompt added to the faculty bank and review flag cleared.');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not add speaking prompt.');
    }
  }

  async function handleAddVivaQuestion(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const subj = SEEDED_SUBJECTS.find((s) => s.code === formSubject) ?? SEEDED_SUBJECTS[0]!;
    const unit = subj.units[0]!;
    const topic = unit.topics[0]!;
    try {
      await apiRequest('/api/faculty/viva-questions', {
        method: 'POST',
        body: {
          subjectCode: subj.code,
          unitId: unit.id,
          topicId: topic.id,
          level: formLevel,
          questionText: vivaText.trim(),
          referenceKeyPoints: vivaKeyPoints.split(';').map((s) => s.trim()).filter(Boolean),
          clearReviewFlag: true,
        },
      });
      setVivaText('');
      setNotice('Faculty viva question added — Dr. Arivu will pick it up immediately.');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not add viva question.');
    }
  }

  async function handleSchedule(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const subj = SEEDED_SUBJECTS.find((s) => s.code === schedSubject) ?? SEEDED_SUBJECTS[0]!;
    const unit = subj.units[0]!;
    try {
      await apiRequest('/api/faculty/scheduled', {
        method: 'POST',
        body: {
          title: schedTitle.trim(),
          subjectCode: subj.code,
          unitId: unit.id,
          startsAt: new Date(schedStartsAt).toISOString(),
          durationMinutes: schedDuration,
          hostLabel: schedHost.trim() || 'Faculty Host',
        },
      });
      setSchedTitle('');
      setNotice('TalkRoom scheduled — it now appears live on the Student Dashboard.');
      void loadScheduled();
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Could not schedule session.');
    }
  }

  async function cancelScheduled(id: string) {
    try {
      await apiRequest(`/api/faculty/scheduled/${id}`, { method: 'DELETE' });
      setScheduled((prev) => prev.filter((s) => s.id !== id));
    } catch {
      setError('Could not cancel scheduled session.');
    }
  }

  async function handleLogoUpload(file: File) {
    setError(null);
    setUploadingLogo(true);
    try {
      const csrf = await ensureCsrfToken();
      const form = new FormData();
      form.append('logo', file);
      const res = await fetch('/api/faculty/logo', {
        method: 'POST',
        credentials: 'include',
        headers: { 'x-csrf-token': csrf },
        body: form,
      });
      const json: unknown = await res.json();
      if (!res.ok) throw new Error('Logo upload failed.');
      setLogoResp(LogoUploadResponseSchema.parse(json));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload logo.');
    } finally {
      setUploadingLogo(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Anonymized aggregate view · Zero individual transcripts or badge givers
          </p>
          <h1 className="mt-1 text-2xl font-bold text-teal-deep sm:text-3xl">Faculty Dashboard</h1>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-line pb-3">
        {(
          [
            ['overview', 'Overview (Aggregates)'],
            ['syllabus', 'Syllabus & CSV Import'],
            ['schedule', 'Scheduled TalkRooms & Logo'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={`inline-flex min-h-11 items-center rounded-full border px-4 text-xs font-semibold ${
              tab === id
                ? 'border-teal bg-teal text-on-teal'
                : 'border-line bg-surface text-ink hover:border-teal'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-brick/50 bg-surface px-4 py-3 text-xs text-brick" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-teal/40 bg-paper px-4 py-3 text-xs text-teal-deep" role="status">
          {notice}
        </div>
      )}

      {/* TAB 1: AGGREGATE ANALYTICS */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="w-48">
              <Select
                label="Subject filter"
                value={subjectFilter || 'ALL'}
                onValueChange={(v) => setSubjectFilter(v === 'ALL' ? '' : v)}
                options={[
                  { value: 'ALL', label: 'All subjects' },
                  ...SEEDED_SUBJECTS.map((s) => ({ value: s.code, label: s.code })),
                ]}
              />
            </div>
            {analytics?.demoNotice && (
              <span className="rounded-full bg-amber px-3 py-1 text-xs font-semibold text-on-amber">
                Demo response
              </span>
            )}
          </div>

          {analytics && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-line bg-surface p-4">
                  <p className="text-xs text-ink-muted">Active students</p>
                  <p className="mt-1 text-2xl font-bold text-teal-deep">{analytics.totalActiveStudents}</p>
                </div>
                <div className="rounded-2xl border border-line bg-surface p-4">
                  <p className="text-xs text-ink-muted">Circles completed</p>
                  <p className="mt-1 text-2xl font-bold text-teal-deep">{analytics.totalCirclesCompleted}</p>
                </div>
                <div className="rounded-2xl border border-line bg-surface p-4">
                  <p className="text-xs text-ink-muted">Avg. Clarity / Structure</p>
                  <p className="mt-1 text-2xl font-bold text-teal-deep">
                    {analytics.avgClarity ?? '—'} / {analytics.avgStructure ?? '—'}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-surface p-4">
                  <p className="text-xs text-ink-muted">Participation rate</p>
                  <p className="mt-1 text-2xl font-bold text-teal-deep">
                    {analytics.participationRatePercent}%
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
                  <h2 className="text-base font-bold text-teal-deep">Common clarity & structure issues</h2>
                  {analytics.commonIssues.map((issue) => (
                    <div key={issue.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-ink">{issue.label}</span>
                        <span className="font-semibold text-teal-deep">{issue.percent}%</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-paper">
                        <div
                          className="h-full bg-teal"
                          style={{ width: `${issue.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </section>

                <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
                  <h2 className="text-base font-bold text-teal-deep">
                    AI Viva usage (aggregate only)
                  </h2>
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl border border-line bg-paper p-3">
                      <p className="text-ink-muted">Total viva sessions</p>
                      <p className="mt-1 text-xl font-bold text-teal-deep">
                        {analytics.vivaUsage.totalSessions}
                      </p>
                    </div>
                    <div className="rounded-xl border border-line bg-paper p-3">
                      <p className="text-ink-muted">Avg. confidence delta</p>
                      <p className="mt-1 text-xl font-bold text-teal-deep">
                        {analytics.vivaUsage.avgConfidenceDelta !== null
                          ? `${analytics.vivaUsage.avgConfidenceDelta >= 0 ? '+' : ''}${analytics.vivaUsage.avgConfidenceDelta}`
                          : '—'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-line bg-paper p-3">
                      <p className="text-ink-muted">Gentle mode</p>
                      <p className="mt-1 text-lg font-bold text-ink">{analytics.vivaUsage.gentleCount}</p>
                    </div>
                    <div className="rounded-xl border border-line bg-paper p-3">
                      <p className="text-ink-muted">Exam mode</p>
                      <p className="mt-1 text-lg font-bold text-ink">{analytics.vivaUsage.examCount}</p>
                    </div>
                  </div>
                </section>
              </div>

              <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-teal-deep">
                    Peer-Appreciation Badge distribution
                  </h2>
                  <span className="text-xs text-ink-muted">
                    {analytics.totalBadgesAwarded} total awarded
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  {analytics.badgeDistribution.map((b) => (
                    <div key={b.badgeTypeId} className="rounded-xl border border-line bg-paper p-3 text-xs">
                      <p className="font-semibold text-ink">{b.label_en}</p>
                      <p className="mt-1 text-lg font-bold text-teal-deep">{b.count}</p>
                    </div>
                  ))}
                </div>
              </section>
              <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-2 text-base font-bold text-teal-deep">
                    <FileText className="h-4 w-4 text-teal" aria-hidden="true" />
                    TalkRoom group summaries
                  </h2>
                  <span className="text-xs text-ink-muted">
                    Anonymized · no names, scores, or rankings
                  </span>
                </div>
                {groupSummaries.length === 0 ? (
                  <p className="rounded-xl border border-line bg-paper p-4 text-xs leading-relaxed text-ink-muted">
                    No group summaries yet. Group summaries are created only for faculty-scheduled
                    TalkRooms where at least 3 participants gave unanimous consent.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {groupSummaries.map((gs) => (
                      <article
                        key={gs.id}
                        className="space-y-2.5 rounded-xl border border-line bg-paper p-4 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-bold text-teal-deep">
                            {gs.subjectCode} · {gs.topic}
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full border border-line-strong bg-surface px-2.5 py-0.5 text-[11px] text-ink">
                              {gs.participantCount} consented
                            </span>
                            {gs.demoLabel && (
                              <span className="rounded-full bg-amber px-2.5 py-0.5 text-[11px] font-semibold text-on-amber">
                                {gs.demoLabel}
                              </span>
                            )}
                          </div>
                        </div>
                        {gs.transcriptReliability !== 'ok' && (
                          <div className="flex items-start gap-2 rounded-lg border border-amber/70 bg-amber-soft px-3 py-2 text-ink">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              <strong>Transcript may be unreliable:</strong>{' '}
                              {gs.reliabilityNote ?? 'Mixed or noisy audio; partial summary shown.'}
                            </span>
                          </div>
                        )}
                        <p className="text-ink">
                          <strong className="font-semibold text-teal-deep">Topics:</strong>{' '}
                          {gs.topicsDiscussed.join(' · ')}
                        </p>
                        {gs.commonUsefulPhrases.length > 0 && (
                          <p className="text-ink">
                            <strong className="font-semibold text-teal-deep">Useful phrases:</strong>{' '}
                            {gs.commonUsefulPhrases.join(' · ')}
                          </p>
                        )}
                        <p className="text-ink-muted">
                          <strong className="font-semibold text-ink">Suggested class step:</strong>{' '}
                          {gs.suggestedClassNextStep}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 2: SYLLABUS & CSV IMPORT */}
      {tab === 'syllabus' && (
        <div className="space-y-6">
          <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-teal-deep">Import syllabus topics via CSV</h2>
                <p className="text-xs text-ink-muted">
                  Processed in memory with formula-injection sanitization and row-level zod validation.
                </p>
              </div>
              <Button variant="outline" onClick={downloadSampleCsv}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Sample CSV
              </Button>
            </div>
            <form onSubmit={(e) => void handleCsvImport(e)} className="space-y-3">
              <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong bg-paper p-4 text-center text-xs text-ink-muted hover:border-teal">
                <Upload className="mb-1.5 h-5 w-5 text-teal" aria-hidden="true" />
                <span>{csvFile ? csvFile.name : 'Click to select a .csv syllabus file (max 1 MB)'}</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
                />
              </label>
              <Button type="submit" disabled={!csvFile || importing}>
                {importing ? 'Validating & importing…' : 'Import CSV'}
              </Button>
            </form>

            {csvResult && (
              <div className="space-y-2 rounded-xl border border-line bg-paper p-4 text-xs">
                <p className="font-semibold text-teal-deep">
                  Imported {csvResult.importedCount} topic(s), skipped {csvResult.skippedCount}.
                </p>
                {csvResult.errors.map((err) => (
                  <p key={`${err.row}-${err.message}`} className="text-brick">
                    Row {err.row}: {err.message}
                  </p>
                ))}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <form
              onSubmit={(e) => void handleAddPrompt(e)}
              className="space-y-3 rounded-2xl border border-line bg-surface p-5"
            >
              <h2 className="text-base font-bold text-teal-deep">Add speaking prompt</h2>
              <div className="grid grid-cols-2 gap-2">
                <Select
                  ariaLabel="Prompt subject"
                  value={formSubject}
                  onValueChange={setFormSubject}
                  options={SEEDED_SUBJECTS.map((s) => ({ value: s.code, label: s.code }))}
                  triggerClassName="bg-paper text-xs"
                />
                <Select
                  ariaLabel="Prompt level"
                  value={String(formLevel)}
                  onValueChange={(v) => setFormLevel(Number(v) as 1 | 2 | 3)}
                  options={[
                    { value: '1', label: 'Level 1' },
                    { value: '2', label: 'Level 2' },
                    { value: '3', label: 'Level 3' },
                  ]}
                  triggerClassName="bg-paper text-xs"
                />
              </div>
              <textarea
                rows={3}
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                required
                placeholder="Write a clear syllabus speaking prompt…"
                className="w-full rounded-lg border border-line-strong bg-paper p-3 text-xs text-ink"
              />
              <Input
                label="Key points (separated by ;)"
                value={promptKeyPoints}
                onChange={(e) => setPromptKeyPoints(e.target.value)}
              />
              <Button type="submit">Add prompt to bank</Button>
            </form>

            <form
              onSubmit={(e) => void handleAddVivaQuestion(e)}
              className="space-y-3 rounded-2xl border border-line bg-surface p-5"
            >
              <h2 className="text-base font-bold text-teal-deep">Add Dr. Arivu viva question</h2>
              <p className="text-xs text-ink-muted">
                Immediately served as “Faculty bank” inside the AI Viva Simulator.
              </p>
              <textarea
                rows={3}
                value={vivaText}
                onChange={(e) => setVivaText(e.target.value)}
                required
                placeholder="Enter a viva question for this unit"
                className="w-full rounded-lg border border-line-strong bg-paper p-3 text-xs text-ink"
              />
              <Input
                label="Reference key points (separated by ;)"
                value={vivaKeyPoints}
                onChange={(e) => setVivaKeyPoints(e.target.value)}
              />
              <Button type="submit">Add viva question</Button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: SCHEDULED TALKROOMS & LOGO */}
      {tab === 'schedule' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleSchedule(e)}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-line bg-surface p-5 sm:grid-cols-2"
          >
            <div className="sm:col-span-2">
              <h2 className="inline-flex items-center gap-2 text-base font-bold text-teal-deep">
                <Calendar className="h-4 w-4 text-teal" aria-hidden="true" />
                Schedule a class-wide TalkRoom
              </h2>
            </div>
            <Input
              label="Title"
              placeholder="Enter session title"
              value={schedTitle}
              onChange={(e) => setSchedTitle(e.target.value)}
              required
            />
            <Select
              label="Subject"
              value={schedSubject}
              onValueChange={setSchedSubject}
              options={SEEDED_SUBJECTS.map((s) => ({
                value: s.code,
                label: `${s.code} — ${s.shortName}`,
              }))}
              triggerClassName="bg-paper"
            />
            <Input
              label="Start date & time"
              type="datetime-local"
              value={schedStartsAt}
              onChange={(e) => setSchedStartsAt(e.target.value)}
              required
            />
            <Input
              label="Host label"
              placeholder="Enter host label"
              value={schedHost}
              onChange={(e) => setSchedHost(e.target.value)}
            />
            <Select
              label="Duration (minutes)"
              value={String(schedDuration)}
              onValueChange={(v) => setSchedDuration(Number(v))}
              options={[
                { value: '20', label: '20 min' },
                { value: '30', label: '30 min' },
                { value: '45', label: '45 min' },
                { value: '60', label: '60 min' },
              ]}
              triggerClassName="bg-paper"
            />
            <div className="flex items-end">
              <Button type="submit">Schedule TalkRoom</Button>
            </div>
          </form>

          <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
            <h2 className="text-base font-bold text-teal-deep">Active scheduled sessions</h2>
            {scheduled.length === 0 ? (
              <p className="text-xs text-ink-muted">No scheduled sessions yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {scheduled.map((s) => (
                  <li key={s.id} className="space-y-3 py-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-ink">{s.title}</p>
                        <p className="text-ink-muted">
                          {s.subjectCode} · {s.durationMinutes} min · {s.hostLabel}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          onClick={() => void handleStartTalkRoom(s)}
                          disabled={startingTalkRoomId === s.id}
                          className="min-h-9 px-3 text-xs"
                        >
                          {startingTalkRoomId === s.id ? 'Opening…' : 'Start TalkRoom'}
                        </Button>
                        <button
                          type="button"
                          onClick={() => setOpenQrId((prev) => (prev === s.id ? null : s.id))}
                          aria-expanded={openQrId === s.id}
                          className="inline-flex min-h-9 items-center gap-1 rounded-full border border-teal px-3 font-semibold text-teal-deep"
                        >
                          <QrCodeIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          {openQrId === s.id ? 'Hide QR' : 'Show QR code'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void cancelScheduled(s.id)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-full border border-brick/40 px-3 font-semibold text-brick"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Cancel
                        </button>
                      </div>
                    </div>
                    {openQrId === s.id && (
                      <QrCode
                        value={`${window.location.origin}/match?subject=${s.subjectCode}`}
                        label={`QR code for ${s.title}`}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
            <h2 className="text-base font-bold text-teal-deep">College logo upload (Cloudinary)</h2>
            <p className="text-xs text-ink-muted">
              PNG, JPEG, WebP, or SVG up to 2 MB. Used only for faculty branding (never student audio).
            </p>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-teal px-4 text-xs font-semibold text-teal-deep hover:bg-paper">
              <Upload className="h-4 w-4" aria-hidden="true" />
              {uploadingLogo ? 'Uploading…' : 'Upload college logo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleLogoUpload(file);
                }}
              />
            </label>
            {logoResp && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-ink">
                <span className="truncate font-mono">{logoResp.url}</span>
                {logoResp.demoLabel && (
                  <span className="rounded-full bg-amber px-2.5 py-0.5 font-semibold text-on-amber">
                    {logoResp.demoLabel}
                  </span>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
