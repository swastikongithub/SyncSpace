import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { can } from '@syncspace/shared/roles';
import { api, NetworkError } from '../../lib/api.js';
import { invalidate, setData } from '../../lib/resource.js';
import { timeAgo } from '../../lib/time.js';
import { useAnnounce } from '../../ui/Announcer.jsx';
import { Button } from '../../ui/Button.jsx';
import { Dialog } from '../../ui/Dialog.jsx';
import { Notice } from '../../ui/Notice.jsx';
import { useDocuments, useRetryOnline } from '../data.js';
import { useWorkspaceContext } from '../shell/WorkspaceLayout.jsx';
import { Sheet, SheetStack } from '../workspaces/SheetStack.jsx';

const WHAT_HAPPENS = {
  owner: 'Restore a document to bring it back for everyone. Deleting one permanently can’t be undone.',
  editor: 'Restore a document to bring it back for everyone. Only owners can delete one permanently.',
  viewer: 'Editors can bring these documents back, and owners can delete them permanently.',
};

const nameOf = (document) => document.title || 'Untitled';
/** A title inside a sentence, cut where it stops helping. */
const inSentence = (document) => (nameOf(document).length > 90 ? `${nameOf(document).slice(0, 88).trimEnd()}…` : nameOf(document));

export function TrashPage() {
  const { workspaceId } = useParams();
  const { workspace, role } = useWorkspaceContext();
  const trash = useDocuments(workspaceId, { trash: true });
  useRetryOnline(trash);
  const announce = useAnnounce();
  const page = useRef(null);
  const [purging, setPurging] = useState(null); // the document the question is about
  const [busy, setBusy] = useState(() => new Set()); // the ids of the documents a request is out for
  const list = trash.data;
  const failed = trash.status === 'error' && !list;

  /** Sends one request; the document leaves the list only once the server has agreed. */
  async function act(document, send, message) {
    setBusy((ids) => new Set(ids).add(document.id));
    try {
      await send();
      const place = list.findIndex((item) => item.id === document.id);
      const next = list[place + 1] ?? list[place - 1];
      setPurging((asked) => (asked?.id === document.id ? null : asked));
      setData(`docs:${workspaceId}:trash`, (items) => items?.filter((item) => item.id !== document.id));
      invalidate(`docs:${workspaceId}`);
      invalidate('workspace'); // the document counts
      announce(message);
      // The pressed button is gone: carry on from the document now in its place.
      requestAnimationFrame(() => {
        if (window.document.activeElement !== window.document.body) return;
        (page.current?.querySelector(`[data-sheet="${next?.id}"] button`) ?? page.current?.querySelector('h1'))?.focus();
      });
    } catch (error) {
      announce(error instanceof NetworkError ? 'The trash needs a connection. Nothing was changed.' : error.message, { urgent: true });
    } finally {
      setBusy((ids) => new Set([...ids].filter((id) => id !== document.id)));
    }
  }

  return (
    <main id="main" ref={page} className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-8 sm:py-8">
      <Link to={`/w/${workspaceId}`} className="inline-flex min-h-11 max-w-full items-center text-sm font-semibold text-carbon underline-offset-2 hover:underline sm:min-h-8">
        <bdi className="truncate">{workspace?.name ?? 'Workspace'}</bdi>
      </Link>
      <h1 tabIndex={-1} className="text-2xl font-bold">
        Trash
      </h1>
      {list?.length === 0 ? (
        <p className="mt-1 max-w-prose text-graphite">Nothing here. A document moved to the trash waits here until someone restores it or an owner deletes it.</p>
      ) : (
        <p className="mb-5 mt-1 max-w-prose text-graphite">{WHAT_HAPPENS[role]}</p>
      )}

      {role && trash.status === 'loading' && !list && (
        <p role="status" className="text-graphite">
          Loading the trash…
        </p>
      )}
      {failed && trash.error instanceof NetworkError && (
        <Notice tone="caution" title="The trash needs a connection">
          It isn’t kept on this device. It appears here once you’re connected.
        </Notice>
      )}
      {failed && !(trash.error instanceof NetworkError) && (
        <Notice tone="error" role="alert" title="The trash couldn’t be loaded" action={<Button onClick={trash.reload}>Try again</Button>}>
          {trash.error.message}
        </Notice>
      )}

      {list?.length > 0 && (
        <SheetStack>
          {list.map((document) => (
            <Sheet key={document.id} id={document.id} state="still" className="flex flex-col gap-3 px-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-5">
              <div className="min-w-0">
                <h2 id={`${document.id}-title`} dir="auto" title={nameOf(document)} className="line-clamp-2 text-left font-writing text-lg font-[620] leading-6 [overflow-wrap:anywhere]">
                  {nameOf(document)}
                </h2>
                <p className="text-sm text-graphite">Moved to the trash {timeAgo(document.deletedAt)}</p>
              </div>
              {can(role, 'doc.untrash') && (
                <div className="flex flex-none flex-wrap gap-1">
                  <Button
                    size="sm"
                    className="min-w-27" // room for the busy mark, so its neighbour stays put
                    aria-describedby={`${document.id}-title`}
                    busy={busy.has(document.id) && purging?.id !== document.id}
                    onClick={() => act(document, () => api.post(`/documents/${document.id}/untrash`), `Restored “${inSentence(document)}”.`)}
                  >
                    Restore
                  </Button>
                  {can(role, 'doc.purge') && (
                    <Button size="sm" variant="quiet" aria-describedby={`${document.id}-title`} onClick={() => setPurging(document)}>
                      Delete permanently
                    </Button>
                  )}
                </div>
              )}
            </Sheet>
          ))}
        </SheetStack>
      )}

      <Dialog
        open={Boolean(purging)}
        onClose={() => setPurging(null)}
        title="Delete permanently?"
        description={
          purging && (
            <>
              <bdi className="font-writing font-[620] text-ink [overflow-wrap:anywhere]">{inSentence(purging)}</bdi>, its history and every saved version are removed for
              everyone. This can’t be undone.
            </>
          )
        }
        size="sm"
      >
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="quiet" data-autofocus onClick={() => setPurging(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            className="min-w-50"
            busy={busy.has(purging?.id)}
            onClick={() => act(purging, () => api.delete(`/documents/${purging.id}`), `Deleted “${inSentence(purging)}” permanently.`)}
          >
            Delete permanently
          </Button>
        </div>
      </Dialog>
    </main>
  );
}
