import { Drawer } from '@base-ui/react/drawer';
import type { RoleCard } from '@thunivu/shared';
import { Volume2, X } from 'lucide-react';
import { canUseSpeechSynthesis, speakEnglish } from '../lib/speech.js';
import { Button } from './ui/Button.js';

interface RoleCardDrawerProps {
  roleCard: RoleCard;
  onInsertStarter?: (starter: string) => void;
  triggerLabel?: string;
}

export function RoleCardDrawer({
  roleCard,
  onInsertStarter,
  triggerLabel = 'Role card',
}: RoleCardDrawerProps) {
  return (
    <Drawer.Root>
      <Drawer.Trigger className="inline-flex min-h-11 items-center justify-center rounded-full border border-teal bg-surface px-4 text-xs font-semibold text-teal-deep transition-colors hover:bg-paper">
        {triggerLabel}
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-0 z-40 bg-ink/40 transition-opacity" />
        <Drawer.Viewport className="fixed inset-x-0 bottom-0 z-50 flex justify-center p-2 sm:p-4">
          <Drawer.Popup className="w-full max-w-md rounded-3xl border border-line-strong bg-surface p-5 text-ink">
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-line-strong" aria-hidden="true" />
            <Drawer.Content className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex min-h-7 items-center rounded-full bg-amber px-3 text-xs font-semibold text-on-amber">
                    {roleCard.title}
                  </span>
                  <Drawer.Title
                    className="mt-2 text-lg font-bold text-teal-deep"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    Your turn guide
                  </Drawer.Title>
                  <Drawer.Description className="mt-1 text-sm text-ink-muted">
                    {roleCard.goal}
                  </Drawer.Description>
                </div>
                <Drawer.Close
                  aria-label="Close role card"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-paper text-ink hover:border-teal"
                >
                  <X className="h-4 w-4" />
                </Drawer.Close>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-ink">Sentence starters</p>
                {roleCard.starters.map((starter) => (
                  <div
                    key={starter}
                    className="flex flex-col gap-2 rounded-xl border border-line bg-paper px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <p className="text-xs leading-relaxed text-ink">“{starter}”</p>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {canUseSpeechSynthesis() && (
                        <button
                          type="button"
                          onClick={() => speakEnglish(starter)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line bg-surface px-2.5 text-xs font-medium text-ink hover:border-teal"
                        >
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Hear it
                        </button>
                      )}
                      {onInsertStarter && (
                        <Drawer.Close
                          onClick={() => onInsertStarter(starter.replace(/…$/, ' '))}
                          className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-full border border-teal bg-surface px-3 text-xs font-semibold text-teal-deep hover:bg-teal hover:text-on-teal"
                        >
                          Use phrase
                        </Drawer.Close>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <Drawer.Close className="w-full">
                <Button variant="outline" fullWidth className="pointer-events-none">
                  Done
                </Button>
              </Drawer.Close>
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
