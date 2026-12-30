import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { Button } from '../ui/Button.jsx';
import { SteadyLabel } from '../ui/SteadyLabel.jsx';

// The pages with nothing to lose: they may switch to a new version by themselves.
const SWITCHES_ITSELF = ['/', '/signin', '/register'];

// Every open tab holds a share of this lock, so a tab can tell whether it is the only one.
const TAB_LOCK = 'syncspace:open-tab';
navigator.locks?.request(TAB_LOCK, { mode: 'shared' }, () => new Promise(() => {})).catch(() => {});

// Typing, or pressing a button, means someone is in the middle of something. Following a link doesn't.
let inUse = false;
document.addEventListener('input', () => (inUse = true), true);
document.addEventListener('click', (event) => (inUse ||= Boolean(event.target.closest?.('button'))), true);

// A switch nobody asked for is under way. Kept here because signing in mounts the whole page anew.
let byItself = false;

/** A new version reloads every open tab, so all of this must hold; if it can't be told, the answer is no. */
async function maySwitch(pathname) {
  // A page loaded past the service worker (Ctrl+Shift+R) may be newer than the other tabs, and they may not hold the lock.
  if (!SWITCHES_ITSELF.includes(pathname) || !navigator.serviceWorker.controller) return false;
  const locks = await navigator.locks?.query().catch(() => null);
  const tabs = locks?.held.filter((lock) => lock.name === TAB_LOCK).length;
  return tabs === 1 && !inUse;
}

/**
 * Registers the service worker (production builds only). When a new version is ready, the landing
 * and sign-in pages switch to it by themselves if nobody would notice; everywhere else it offers —
 * never forces — a reload, so nobody loses their place mid-sentence.
 */
export function UpdatePrompt() {
  const { pathname } = useLocation();
  const [update, setUpdate] = useState(null);
  const [asking, setAsking] = useState(false);
  const [reloading, setReloading] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    let cancelled = false;
    import('virtual:pwa-register').then(({ registerSW }) => {
      if (cancelled) return;
      const updateSW = registerSW({
        onNeedRefresh: () => setUpdate(() => updateSW),
        // The browser may take a while to switch. If someone began typing meanwhile, ask after all.
        onNeedReload: () => {
          if (byItself && inUse) setUpdate(() => () => window.location.reload());
          else window.location.reload();
        },
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!update) return undefined;
    let current = true;
    void maySwitch(pathname).then((yes) => {
      if (!current) return;
      if (yes) {
        byItself = true;
        void update(true);
      } else setAsking(true);
    });
    return () => {
      current = false;
    };
  }, [update, pathname]);

  if (!update || !asking) return null;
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
            byItself = false;
            void update(true);
          }}
        >
          <SteadyLabel show={reloading ? 'busy' : 'reload'} labels={{ reload: 'Reload', busy: 'Reloading…' }} />
        </Button>
      </div>
    </div>
  );
}
