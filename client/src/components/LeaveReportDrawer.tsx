import { Drawer } from '@base-ui/react/drawer';
import { useState, type FormEvent } from 'react';
import { Flag, X } from 'lucide-react';
import type { ReportReason, RoomParticipant } from '@thunivu/shared';
import { apiRequest, ApiRequestError } from '../lib/api.js';
import { Button } from './ui/Button.js';
import { Select } from './ui/Select.js';

interface LeaveReportDrawerProps {
  roomId: string;
  peers: RoomParticipant[];
  onLeave: () => void;
}

const REASONS: { value: ReportReason; label: string }[] = [
  { value: 'harassment', label: 'Harassment or disrespectful behaviour' },
  { value: 'inappropriate_language', label: 'Inappropriate language' },
  { value: 'off_topic_disruption', label: 'Repeated off-topic disruption' },
  { value: 'safety_concern', label: 'Safety concern' },
  { value: 'other', label: 'Other' },
];

export function LeaveReportDrawer({ roomId, peers, onLeave }: LeaveReportDrawerProps) {
  const [targetPeerId, setTargetPeerId] = useState(peers[0]?.sessionPeerId ?? '');
  const [reason, setReason] = useState<ReportReason>('harassment');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submitReport(event: FormEvent) {
    event.preventDefault();
    if (!targetPeerId) return;
    setError(null);
    setStatus(null);
    setSubmitting(true);
    try {
      await apiRequest(`/api/rooms/${roomId}/report`, {
        method: 'POST',
        body: { targetSessionPeerId: targetPeerId, reason, note: note.trim() || undefined },
      });
      setStatus('Report submitted privately to admins for review.');
      setNote('');
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Drawer.Root>
      <Drawer.Trigger className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-brick bg-surface px-4 text-xs font-semibold text-brick hover:bg-brick hover:text-on-brick">
        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
        Leave / Report
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-0 z-40 bg-ink/40" />
        <Drawer.Viewport className="fixed inset-x-0 bottom-0 z-50 flex justify-center p-2 sm:p-4">
          <Drawer.Popup className="w-full max-w-md rounded-3xl border border-line-strong bg-surface p-5 text-ink">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line-strong" aria-hidden="true" />
            <Drawer.Content className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Drawer.Title
                    className="text-lg font-bold text-teal-deep"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Leave or report safely
                  </Drawer.Title>
                  <Drawer.Description className="text-xs text-ink-muted">
                    Reports are private and reviewed only by safety admins.
                  </Drawer.Description>
                </div>
                <Drawer.Close
                  aria-label="Close"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-line bg-paper text-ink"
                >
                  <X className="h-4 w-4" />
                </Drawer.Close>
              </div>

              <Button variant="danger" fullWidth onClick={onLeave}>
                Leave speaking circle now
              </Button>

              {peers.length > 0 && (
                <form onSubmit={(e) => void submitReport(e)} className="space-y-3 border-t border-line pt-4">
                  <p className="text-xs font-semibold text-ink">Report a participant</p>
                  {status && (
                    <p className="rounded-lg border border-teal/50 bg-paper px-3 py-2 text-xs text-teal-deep">
                      {status}
                    </p>
                  )}
                  {error && (
                    <p className="rounded-lg border border-brick/50 bg-paper px-3 py-2 text-xs text-brick" role="alert">
                      {error}
                    </p>
                  )}
                  <Select
                    ariaLabel="Select peer"
                    value={targetPeerId}
                    onValueChange={setTargetPeerId}
                    options={peers.map((peer) => ({
                      value: peer.sessionPeerId,
                      label: peer.displayName,
                    }))}
                    triggerClassName="bg-paper text-xs"
                  />
                  <Select
                    ariaLabel="Select reason"
                    value={reason}
                    onValueChange={(val) => setReason(val as ReportReason)}
                    options={REASONS.map((item) => ({
                      value: item.value,
                      label: item.label,
                    }))}
                    triggerClassName="bg-paper text-xs"
                  />
                  <textarea
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Optional short note (private to admins)"
                    className="w-full rounded-lg border border-line-strong bg-paper p-2.5 text-xs text-ink"
                  />
                  <Button type="submit" variant="outline" fullWidth disabled={submitting}>
                    {submitting ? 'Sending report…' : 'Submit private report'}
                  </Button>
                </form>
              )}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
