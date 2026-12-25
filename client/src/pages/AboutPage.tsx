import { Link } from 'react-router-dom';

export function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
      <div>
        <h1 className="text-3xl font-bold text-teal-deep">About Thunivu</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          Thunivu (<span lang="ta" style={{ fontFamily: 'var(--font-tamil)' }}>துணிவு</span>,
          courage) is a calm, syllabus-based English speaking lab built for first-year engineering
          students from Tamil-medium backgrounds.
        </p>
      </div>

      <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-lg font-bold text-teal-deep">How anonymity & privacy work</h2>
        <ul className="space-y-2 text-sm leading-relaxed text-ink-muted">
          <li>• Peers see only your chosen pseudonym and avatar inside rooms.</li>
          <li>• No video is used. Audio is discarded after transcription.</li>
          <li>• Speech may be processed by cloud services to generate transcripts and Tamil cues.</li>
          <li>• Anonymity is from peers, not your institution: admins can map pseudonyms to student IDs for attendance or safety only.</li>
          <li>• Peer badges are positive-only, fixed-catalogue, and never reveal who gave them.</li>
        </ul>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link
          to="/register"
          className="inline-flex min-h-11 items-center rounded-full bg-teal px-6 text-sm font-semibold text-on-teal hover:bg-teal-deep"
        >
          Create account
        </Link>
        <Link
          to="/status"
          className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-surface px-5 text-sm font-semibold text-ink hover:border-teal"
        >
          Check service status
        </Link>
      </div>
    </div>
  );
}
