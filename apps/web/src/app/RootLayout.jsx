import { lazy, Suspense } from 'react';
import { Navigate, Outlet, ScrollRestoration, useLocation, useRouteError } from 'react-router';
import { deviceMemory } from '../lib/device-memory.js';
import { SessionEndedDialog } from '../features/account/SessionEndedDialog.jsx';
import { usePageTitle } from '../features/auth/AuthPages.jsx';
import { LandingPage } from '../features/landing/LandingPage.jsx';
import { Brand } from '../ui/Brand.jsx';
import { Button, ButtonLink } from '../ui/Button.jsx';
import { useAuth } from './auth.jsx';
import { UpdatePrompt } from './UpdatePrompt.jsx';

const BackgroundSync = lazy(() => import('../sync/BackgroundSync.jsx').then((module) => ({ default: module.BackgroundSync })));

export function RootLayout() {
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-sheet bg-sheet px-4 py-2 font-semibold text-ink shadow-sheet focus:not-sr-only focus:px-4 focus:py-2 focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <Outlet />
      {/* Standing notes, one above the other, clear of the header and of each other. */}
      <div className="ss-notes fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 flex flex-col gap-2 sm:left-auto sm:items-end">
        <SessionEndedDialog />
        <UpdatePrompt />
      </div>
      <ScrollRestoration />
    </>
  );
}

/**
 * A quiet full-page state on the desk (loading, not found, errors). The name and the sheet lie where
 * they do on the workspaces page, so what follows takes their place without a jump.
 */
export function DeskMessage({ title, children, action }) {
  return (
    <div className="min-h-dvh bg-desk">
      <header className="border-b border-rule">
        <div className="flex h-14 items-center px-2 max-sm:pl-[17px] sm:px-4">
          <Brand />
        </div>
      </header>
      <main id="main" className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-8">
        <div className="rounded-sheet bg-sheet px-4 py-5 shadow-sheet sm:px-8 sm:py-7">
          <h1 className="text-2xl font-bold">{title}</h1>
          {children && <div className="mt-1 text-graphite">{children}</div>}
          {action && (
            <div className="mt-5 flex flex-wrap gap-2 max-[14rem]:*:h-auto max-[14rem]:*:min-h-11 max-[14rem]:*:whitespace-normal max-[14rem]:*:py-2">{action}</div>
          )}
        </div>
      </main>
    </div>
  );
}

export function RequireUser() {
  const auth = useAuth();
  const location = useLocation();
  if (auth.status === 'checking' && !auth.user) {
    return <DeskMessage title="Opening SyncSpace…" />;
  }
  if (auth.status === 'signed-out' || !auth.user) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`);
    return <Navigate to={`/signin?next=${next}`} replace />;
  }
  return (
    <>
      <Suspense fallback={null}>
        <BackgroundSync />
      </Suspense>
      <Outlet />
    </>
  );
}

/** `/`: the landing page for visitors; people signed in on this device go to their workspace. */
export function Home() {
  const auth = useAuth();
  if (!auth.user || auth.status === 'signed-out') return <LandingPage />;
  const last = deviceMemory.lastWorkspace(auth.user.id);
  return <Navigate to={last ? `/w/${last}` : '/w'} replace />;
}

export function NotFound() {
  const { user } = useAuth();
  usePageTitle('SyncSpace: nothing at this address');
  return (
    <DeskMessage
      title="There’s nothing at this address"
      action={
        <ButtonLink to={user ? '/w' : '/'} variant="primary">
          {user ? 'Open your workspaces' : 'Go to SyncSpace'}
        </ButtonLink>
      }
    >
      Part of the link may be missing or mistyped.
    </DeskMessage>
  );
}

export function RouteError() {
  const error = useRouteError();
  const chunkFailed = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(
    error?.message ?? '',
  );
  const offlineChunk = chunkFailed && navigator.onLine === false;
  return (
    <DeskMessage
      title={
        offlineChunk
          ? 'This part of SyncSpace isn’t on this device yet'
          : chunkFailed
            ? 'This part of SyncSpace didn’t finish loading'
            : 'Something went wrong on this page'
      }
      action={
        <Button variant="primary" onClick={() => window.location.reload()}>
          Reload the page
        </Button>
      }
    >
      {offlineChunk
        ? 'It hasn’t been downloaded yet and you appear to be offline. Reconnect and reload.'
        : chunkFailed
          ? 'The app may have just been updated. Reload to get the latest version.'
          : 'Your documents are safe: edits are saved on this device as you type. Reloading usually fixes this.'}
    </DeskMessage>
  );
}
