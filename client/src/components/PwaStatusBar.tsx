import { useEffect, useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useAuth } from '../lib/auth.js';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const INSTALL_DISMISSED_KEY = 'thunivu-install-dismissed';

export function PwaStatusBar() {
  const { wakingUp } = useAuth();
  const [online, setOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(INSTALL_DISMISSED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [showIosTip, setShowIosTip] = useState(false);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    // Subtle iOS Safari install tip (never blocks onboarding/rooms)
    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    if (isIos && !isStandalone && !dismissed) {
      setShowIosTip(true);
    }

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, [dismissed]);

  function dismissInstall() {
    setDismissed(true);
    setShowIosTip(false);
    setInstallEvent(null);
    try {
      window.localStorage.setItem(INSTALL_DISMISSED_KEY, 'true');
    } catch {
      // ignore
    }
  }

  async function triggerInstall() {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice;
    dismissInstall();
  }

  if (online && !wakingUp && (dismissed || (!installEvent && !showIosTip))) {
    return null;
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-2 px-4 pt-3 sm:px-6">
      {!online && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 rounded-xl border border-amber/60 bg-amber-soft px-4 py-2.5 text-xs text-ink"
        >
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            You are offline. Cached pages and <strong>/demo</strong> stay viewable; live circles
            will resume once you reconnect.
          </span>
        </div>
      )}

      {online && wakingUp && (
        <div
          role="status"
          className="rounded-xl border border-teal/30 bg-surface px-4 py-2.5 text-xs text-ink"
        >
          Waking up the study server — first load can take ~20–30 seconds on free hosting.
        </div>
      )}

      {!dismissed && (installEvent || showIosTip) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 py-2 text-xs text-ink">
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 shrink-0 text-teal" aria-hidden="true" />
            {installEvent ? (
              <span>Install Thunivu for quick access from your home screen.</span>
            ) : (
              <span>
                On iPhone/iPad: tap <strong>Share</strong> → <strong>Add to Home Screen</strong> to
                install Thunivu.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {installEvent && (
              <button
                type="button"
                onClick={() => void triggerInstall()}
                className="inline-flex min-h-9 items-center rounded-full bg-teal px-3.5 text-xs font-semibold text-on-teal hover:bg-teal-deep"
              >
                Install Thunivu
              </button>
            )}
            <button
              type="button"
              onClick={dismissInstall}
              aria-label="Dismiss install notice"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-paper text-ink"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
