import { useRef, useState } from 'react';
import { useParams } from 'react-router';
import { can } from '@syncspace/shared/roles';
import { api } from '../../lib/api.js';
import { invalidate, setData } from '../../lib/resource.js';
import { timeAgo } from '../../lib/time.js';
import { useAnnounce } from '../../ui/Announcer.jsx';
import { Button } from '../../ui/Button.jsx';
import { useDocuments, useRetryOnline } from '../data.js';
import { ConfirmDialog } from '../members/ConfirmDialog.jsx';
import { errorText } from '../members/errors.js';
import { NotLoaded } from '../shell/NotLoaded.jsx';
import { PageHead } from '../shell/PageHead.jsx';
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
  const { role } = useWorkspaceContext();
  const trash = useDocuments(workspaceId, { trash: true });
  useRetryOnline(trash);
  const announce = useAnnounce();
  const page = useRef(null);
  const [purging, setPurging] = useState(null); // the document the question is about
  const [restoring, setRestoring] = useState(() => new Set()); // the ids of the documents on their way back
  const list = trash.data;
  const failed = trash.status === 'error' && !list;

  /** Takes a document out of the list, once the server has agreed, and says what became of it. */
  function gone(document, message) {
    const place = list.findIndex((item) => item.id === document.id);
    const next = list[place + 1] ?? list[place - 1];
    setData(`docs:${workspaceId}:trash`, (items) => items?.filter((item) => item.id !== document.id));
    invalidate(`docs:${workspaceId}`);
    invalidate('workspace'); // the document counts
    announce(message);
    // The pressed button is gone: carry on from the document now in its place.
    requestAnimationFrame(() => {
      if (window.document.activeElement !== window.document.body) return;
      (page.current?.querySelector(`[data-sheet="${next?.id}"] button`) ?? page.current?.querySelector('h1'))?.focus();
    });
  }

  async function restore(document) {
    setRestoring((ids) => new Set(ids).add(document.id));
    try {
      await api.post(`/documents/${document.id}/untrash`);
      gone(document, `Restored “${inSentence(document)}”.`);
    } catch (error) {
      announce(errorText(error, 'The document couldn’t be restored.'), { urgent: true });
    } finally {
      setRestoring((ids) => new Set([...ids].filter((id) => id !== document.id)));
    }
  }

  async function purge(document) {
    await api.delete(`/documents/${document.id}`);
    setPurging(null);
    gone(document, `Deleted “${inSentence(document)}” permanently.`);
  }

  return (
    <main id="main" ref={page} className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-8 sm:py-8">
      <div className="mb-5">
        <PageHead title="Trash">
          {list?.length === 0 ? 'Nothing here. A document moved to the trash waits here until someone restores it or an owner deletes it.' : WHAT_HAPPENS[role]}
        </PageHead>
      </div>

      {role && trash.status === 'loading' && !list && (
        <p role="status" className="text-graphite">
          Loading the trash…
        </p>
      )}
      {role && failed && <NotLoaded resource={trash} offline="The trash needs a connection" failed="The trash couldn’t be loaded" why="It isn’t kept on this device." />}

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
                    aria-describedby={`${document.id}-title`}
                    busy={restoring.has(document.id)}
                    busyLabel="Restore" // a longer word would not fit beside “Delete permanently” on a phone
                    onClick={() => restore(document)}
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

      <ConfirmDialog
        open={Boolean(purging)}
        onClose={() => setPurging(null)}
        title="Delete permanently?"
        keep="Keep it"
        act="Delete permanently"
        busyLabel="Deleting…"
        onAct={() => purge(purging)}
      >
        <p>
          <bdi className="font-writing font-[620] [overflow-wrap:anywhere]">{purging && inSentence(purging)}</bdi>, its history and every saved version are removed for
          everyone. This can’t be undone.
        </p>
      </ConfirmDialog>
    </main>
  );
}
