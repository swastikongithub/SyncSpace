import { useEffect, useRef, useState } from 'react';
import { can } from '@syncspace/shared/roles';
import { VersionPreview } from '../../editor/VersionPreview.jsx';
import { api, ApiError } from '../../lib/api.js';
import { invalidate } from '../../lib/resource.js';
import { useLasting } from '../../lib/use-after.js';
import { useAnnounce } from '../../ui/Announcer.jsx';
import { Button } from '../../ui/Button.jsx';
import { Dialog } from '../../ui/Dialog.jsx';
import { returnToPlace } from '../history/place.js';
import { describeVersion, versionTime } from '../history/versions.js';
import { SheetLines } from './DocumentStates.jsx';

/**
 * Shows a stored version in place of the live document, with a safe restore. Keyed by version.
 * It is a copy, not the page: grey paper under a violet label that stays in view, with the way back.
 */
export function VersionViewer({ docId, version, role, online, onClose }) {
  const announce = useAnnounce();
  const [state, setState] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const slow = useLasting(restoring, 400);
  const root = useRef(null);
  const heading = useRef(null);
  const { title, named, detail } = describeVersion(version);
  const time = versionTime(version.createdAt);
  const canRestore = can(role, 'history.restore');

  // Bring the version into view and move focus to it, so keyboard and screen-reader users land
  // there: one frame later, after the history dialog on a phone has given focus back to its button.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      root.current?.scrollIntoView({ block: 'start' });
      heading.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  // `online` is here so that a version that couldn't be fetched opens once the connection is back.
  const loaded = state !== null;
  useEffect(() => {
    if (loaded) return undefined;
    let cancelled = false;
    api
      .getBytes(`/documents/${docId}/versions/${version.id}/content`)
      .then((bytes) => {
        if (cancelled) return;
        setState(bytes);
        setError(null);
      })
      .catch((failure) => !cancelled && setError(failure));
    return () => {
      cancelled = true;
    };
  }, [docId, version.id, loaded, online, attempt]);

  function close() {
    onClose();
    // Back to where they were reading, and to the control they came from.
    requestAnimationFrame(() => {
      returnToPlace();
      const from = document.querySelector(`[data-version="${version.id}"]`) ?? document.querySelector('main button[aria-label="History"]');
      from?.focus({ preventScroll: true });
    });
  }

  async function restore() {
    if (restoring) return;
    setRestoring(true);
    try {
      await api.post(`/documents/${docId}/versions/${version.id}/restore`);
      invalidate(`versions:${docId}`);
      announce('Restored. To undo it, restore “Before restoring…” from History.');
      setConfirming(false);
      close();
    } catch (failure) {
      announce(failure instanceof ApiError ? failure.message : 'Nothing was restored: the server can’t be reached.', { urgent: true });
      setRestoring(false);
    }
  }

  return (
    <section
      ref={root}
      aria-labelledby="version-heading"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !confirming) close();
      }}
      className="mx-auto mt-3 max-w-[46rem] scroll-mt-[calc(8.75rem+1px)] rounded-sheet bg-desk-raised shadow-sheet sm:scroll-mt-[calc(8.25rem+1px)]"
    >
      {/* It stays below the document bar while the version scrolls, unless the window is too low for that. */}
      <div className="z-[5] flex flex-col gap-3 rounded-t-sheet border border-carbon/40 bg-carbon-wash px-4 py-3 sm:flex-row sm:items-center sm:gap-5 sm:px-5 [@media(min-height:32rem)]:sticky [@media(min-height:32rem)]:top-[calc(7rem+1px)] sm:[@media(min-height:32rem)]:top-[calc(6.5rem+1px)]">
        <div className="min-w-0 flex-1">
          <h2 id="version-heading" ref={heading} tabIndex={-1} className="font-bold tabular-nums">
            Earlier version from {time}
          </h2>
          <p className="text-sm [overflow-wrap:anywhere]">
            <span className={named ? 'font-writing' : ''}>{title}</span>. {detail}.
          </p>
          {canRestore && !online && <p className="text-sm">Restoring it needs a connection.</p>}
          {!canRestore && <p className="text-sm">An editor can restore it.</p>}
        </div>
        <div className="flex flex-wrap gap-2 sm:flex-none">
          <Button size="sm" onClick={close} className="max-sm:h-auto max-sm:min-h-11 max-sm:flex-auto max-sm:whitespace-normal">
            Back to the document
          </Button>
          {canRestore && (
            <Button size="sm" variant="primary" onClick={() => setConfirming(true)} disabled={!online || !state} className="max-sm:flex-auto">
              Restore<span className="-ml-1 max-sm:sr-only">this version</span>
            </Button>
          )}
        </div>
      </div>
      <div className="px-6 py-10 sm:px-14 sm:py-14">
        {error && !state && (
          <div role="alert" className="flex min-h-[60vh] flex-col items-start gap-4">
            <p className={online ? 'font-semibold text-correction' : 'text-graphite'}>
              {error instanceof ApiError
                ? error.message
                : online
                  ? 'This version couldn’t be loaded: the server can’t be reached.'
                  : 'Versions are kept on the server. This one opens here when you’re back online.'}
            </p>
            {online && (
              <Button size="sm" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </Button>
            )}
          </div>
        )}
        {!error && !state && <SheetLines label="Opening the version…" />}
        {state && <VersionPreview state={state} />}
      </div>

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Restore this version?"
        description={`The document goes back to its text from ${time}, for everyone at once.`}
        size="sm"
      >
        <p>The text it has now is kept first. To undo this, open History and restore “Before restoring…”.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button data-autofocus variant="quiet" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
          {/* Room for the busy mark, so its neighbour stays put. */}
          <Button variant="primary" className="min-w-43" onClick={restore} busy={slow}>
            Restore version
          </Button>
        </div>
      </Dialog>
    </section>
  );
}
