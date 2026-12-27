import { useEffect, useState } from 'react';
import { Button } from '../ui/Button.jsx';
import { SteadyLabel } from '../ui/SteadyLabel.jsx';

/**
 * Registers the service worker (production builds only) and offers — never forces — a reload
 * when a new version is ready, so nobody loses their place mid-sentence.
 */
export function UpdatePrompt() {
  const [update, setUpdate] = useState(null);
  const [reloading, setReloading] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    let cancelled = false;
    import('virtual:pwa-register').then(({ registerSW }) => {
      if (cancelled) return;
      const updateSW = registerSW({
        onNeedRefresh: () => setUpdate(() => updateSW),
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!update) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 rounded-lg bg-sheet py-1.5 pl-4 pr-1.5 text-ink shadow-lifted">
      <p className="flex-1 basis-52 leading-snug">A new version of SyncSpace is ready.</p>
      <div className="flex gap-1">
        <Button size="sm" variant="quiet" onClick={() => setUpdate(null)}>
          Later
        </Button>
        <Button
          size="sm"
          variant="primary"
          aria-disabled={reloading || undefined}
          onClick={() => {
            if (reloading) return;
            setReloading(true);
            void update(true);
          }}
        >
          <SteadyLabel show={reloading ? 'busy' : 'reload'} labels={{ reload: 'Reload', busy: 'Reloading…' }} />
        </Button>
      </div>
    </div>
  );
}
