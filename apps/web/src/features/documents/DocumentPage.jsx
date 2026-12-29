import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Download, History, Link2, MoreHorizontal, Pin, PinOff, Trash2 } from 'lucide-react';
import { can } from '@syncspace/shared/roles';
import { useAuth } from '../../app/auth.jsx';
import { DocumentEditor } from '../../editor/DocumentEditor.jsx';
import { api, ApiError, NetworkError } from '../../lib/api.js';
import { copyText } from '../../lib/clipboard.js';
import { useOnline } from '../../lib/online.js';
import { invalidate, setData } from '../../lib/resource.js';
import { describeSync, hasOpened, transitionMessage } from '../../sync/status.js';
import { useCalm } from '../../sync/useCalm.js';
import { useDocSession } from '../../sync/useDocSession.js';
import { usePresence } from '../../sync/usePresence.js';
import { useSlipped } from '../../sync/useSlipped.js';
import { useAnnounce } from '../../ui/Announcer.jsx';
import { Button } from '../../ui/Button.jsx';
import { Dialog } from '../../ui/Dialog.jsx';
import { Menu } from '../../ui/Menu.jsx';
import { byKeyboard } from '../../ui/motion.js';
import { Notice } from '../../ui/Notice.jsx';
import { PlySheet } from '../../ui/Ply.jsx';
import { RegistrationMark } from '../../ui/RegistrationMark.jsx';
import { useDocumentMeta, useDocuments } from '../data.js';
import { HistoryPanel } from '../history/HistoryPanel.jsx';
import { useWorkspaceContext } from '../shell/WorkspaceLayout.jsx';
import { CopiesPanel } from './CopiesPanel.jsx';
import { LoadingSheet, LockedState, NotOnDeviceState, SheetMessage, StateLink } from './DocumentStates.jsx';
import { StandingNote } from './StandingNote.jsx';
import { VersionViewer } from './VersionViewer.jsx';

const WIDE_QUERY = '(min-width: 80rem)';

function useWideLayout() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE_QUERY).matches);
  useEffect(() => {
    const list = window.matchMedia(WIDE_QUERY);
    const onChange = () => setWide(list.matches);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, []);
  return wide;
}

/** Re-renders every second while a countdown is visible (e.g. "retrying in 4s"). */
function useTicker(active) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [active]);
}

function downloadHtml(editor, title) {
  const name = (title || 'Untitled').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Untitled';
  const escapedTitle = name.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const html = `<!doctype html>\n<meta charset="utf-8">\n<title>${escapedTitle}</title>\n${editor.getHTML()}\n`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const link = window.document.createElement('a');
  link.href = url;
  link.download = `${name}.html`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Faults the page itself explains: a dialog, a notice, or a message in place of the sheet. */
const EXPLAINED = new Set([4401, 4403, 4404, 4410]);
/** Of those, the ones whose notice is read out as it appears. */
const READ_OUT = new Set([4401, 4403]);

/** Where the text is that was here before a merge took some of it (see sync/recoveries.js). */
function whereKept({ stored, uploaded }, name) {
  if (uploaded) return `Your copy from before is in History: “Offline copy from ${name}”.`;
  if (stored) return 'Your copy from before is kept on this device, and is added to History when the server can be reached.';
  return 'Your copy from before couldn’t be kept. History has the versions kept earlier.';
}

function PresenceStack({ people }) {
  if (people.length === 0) return null;
  return (
    <div className="hidden items-center sm:flex" aria-label={`Here now: ${people.map((p) => p.name).join(', ')}`} role="img">
      {people.slice(0, 3).map((person, index) => (
        <span key={person.id} title={person.name} className={`rounded-sheet ring-2 ring-desk ${index > 0 ? '-ml-1.5' : ''}`}>
          <PlySheet person={person} />
        </span>
      ))}
      {people.length > 3 && <span className="ml-1.5 text-sm text-graphite">+{people.length - 3}</span>}
    </div>
  );
}

/** A page of its own for each document: no notice, open version or title is carried to the next. */
export function DocumentPage() {
  const { docId } = useParams();
  return <OpenDocument key={docId} />;
}

function OpenDocument() {
  const { docId, workspaceId } = useParams();
  const { role: workspaceRole } = useWorkspaceContext();
  const auth = useAuth();
  const online = useOnline();
  const announce = useAnnounce();
  const navigate = useNavigate();
  const location = useLocation();
  const wide = useWideLayout();
  const meta = useDocumentMeta(docId);
  const documents = useDocuments(workspaceId);
  const info = meta.data?.document ?? null;

  const [editor, setEditor] = useState(null);
  const [toolbarTarget, setToolbarTarget] = useState(null);
  // null | 'copies' (a dialog, on narrow windows) | 'history'. Wide windows show the copies beside the
  // document whenever the history isn't open.
  const [panel, setPanel] = useState(null);
  const [version, setVersion] = useState(null);
  const [notice, setNotice] = useState(null);
  const historyButton = useRef(null);
  const [confirmTrash, setConfirmTrash] = useState(false);
  const [trashing, setTrashing] = useState(false);

  const onRecovery = useCallback(
    ({ stored, uploaded }) => {
      setNotice({ kind: 'recovered', stored, uploaded });
      announce(`Some of the text you wrote offline is gone: the passage it was in had been deleted.${stored ? ' Your copy from before is kept.' : ''}`, {
        urgent: true,
        visible: false,
      });
      invalidate(`versions:${docId}`);
    },
    [announce, docId],
  );
  const onRestored = useCallback(
    (event) => {
      invalidate(`versions:${docId}`);
      if (version && event.by?.id === auth.user.id) return; // restored from this very page, which says so itself
      setNotice({ kind: 'restored', by: event.by });
      announce(`${event.by?.name ?? 'Someone'} restored an earlier version of this document.`, { visible: false });
    },
    [announce, docId, version, auth.user.id],
  );

  const { phase, session, state, hasStorage, takeOver } = useDocSession(docId, {
    workspaceId,
    title: info?.title,
    onRecovery,
    onRestored,
  });
  // The server says on connecting, and at once when it changes; until then, what was last known.
  const role = state.role ?? meta.data?.role ?? workspaceRole;
  const people = usePresence(session);
  useTicker(state.connection === 'waiting');
  // `exact` decides and counts. `summary` is what is shown: its words hold still while writing, and
  // the mark and the pile move only when a copy is really out.
  const exact = session ? describeSync(state, { hasStorage }) : null;
  const slipped = useSlipped((exact?.pending ?? 0) > 0, exact?.connected ?? false);
  const summary = useCalm(exact, slipped);
  const mark = summary?.mark === 'sending' && !slipped ? 'register' : summary?.mark;

  // Announce meaningful transitions (offline, back online, faults) for screen-reader users.
  const previous = useRef(null);
  useEffect(() => {
    if (!summary) return;
    const message = transitionMessage(previous.current, summary);
    previous.current = summary;
    if (!message || READ_OUT.has(state.blocked?.code) || state.readOnlyRejected) return;
    const fault = summary.mark === 'fault';
    announce(message, { visible: fault && !EXPLAINED.has(state.blocked?.code), urgent: fault });
  });

  // A socket closed for an ended session shows the sign-in dialog instead of leaving the page.
  const blockedCode = state.blocked?.code;
  const { expire } = auth;
  useEffect(() => {
    if (blockedCode === 4401) expire();
  }, [blockedCode, expire]);
  useEffect(() => {
    if (auth.status === 'signed-in' && session && blockedCode === 4401) session.reconnect();
  }, [auth.status, session, blockedCode]);

  // The title as it stands in the document. The server's own record of it follows a little later, so
  // whatever was last fetched is put right here, for the bar and for the lists.
  const [written, setWritten] = useState(null);
  useEffect(() => {
    if (!editor) return undefined;
    const read = () => setWritten(editor.state.doc.firstChild?.textContent ?? '');
    read();
    editor.on('update', read);
    return () => {
      editor.off('update', read);
      setWritten(null);
    };
  }, [editor]);
  const listed = documents.data?.find((item) => item.id === docId)?.title;
  const fetched = info?.title;
  useEffect(() => {
    if (written === null) return;
    if (fetched !== undefined && fetched !== written) {
      setData(`doc:${docId}`, (current) => ({ ...current, document: { ...current.document, title: written } }));
    }
    if (listed !== undefined && listed !== written) {
      setData(`docs:${workspaceId}`, (list) => list.map((item) => (item.id === docId ? { ...item, title: written } : item)));
    }
  }, [written, fetched, listed, docId, workspaceId]);

  // Null until it is known: "Untitled" is said only of a document that has no title.
  const title = written ?? fetched ?? listed ?? null;
  // The browser's tab names the document, so that several open ones can be told apart.
  useEffect(() => {
    if (title === null) return undefined;
    window.document.title = `${title || 'Untitled'} - SyncSpace`;
    return () => (window.document.title = 'SyncSpace');
  }, [title]);
  // The server states the role on connect. Before that (e.g. opened offline), use the role saved on
  // this device; the server still refuses edits from a role that no longer allows them.
  const canEdit = !state.blocked && (state.role ? Boolean(session?.canEdit) : can(role, 'doc.edit'));
  const canOrganize = can(role, 'doc.organize');

  function showCopies() {
    if (!wide) return setPanel('copies');
    // Already beside the document: close the history if it is in the way, and go to them.
    setPanel(null);
    requestAnimationFrame(() => window.document.getElementById('copies-heading')?.focus());
  }

  async function togglePin() {
    const pinned = !info.pinned;
    try {
      const { document: updated } = await api.patch(`/documents/${docId}`, { pinned });
      setData(`doc:${docId}`, (current) => ({ ...current, document: updated }));
      invalidate(`docs:${workspaceId}`);
      announce(pinned ? 'Pinned to the top of the list.' : 'Unpinned.');
    } catch (error) {
      announce(error instanceof NetworkError ? 'Pinning needs a connection.' : error.message, { urgent: true });
    }
  }

  async function moveToTrash() {
    setTrashing(true);
    try {
      await api.post(`/documents/${docId}/trash`);
      invalidate(`docs:${workspaceId}`);
      announce('Moved to the trash.');
      navigate(`/w/${workspaceId}`);
    } catch (error) {
      setTrashing(false);
      setConfirmTrash(false);
      announce(error instanceof NetworkError ? 'Moving to the trash needs a connection.' : error.message, { urgent: true });
    }
  }

  async function untrash() {
    try {
      await api.post(`/documents/${docId}/untrash`);
      invalidate(`docs:${workspaceId}`);
      await meta.reload();
      session?.reconnect();
    } catch (error) {
      announce(error.message, { urgent: true });
    }
  }

  const pending = exact?.pending ?? 0;
  const pendingPhrase = `${pending.toLocaleString()} ${pending === 1 ? 'edit' : 'edits'}`;

  // ---- Whole-page states ---------------------------------------------------------------
  let body = null;
  const metaMissing = meta.status === 'error' && meta.error instanceof ApiError && meta.error.status === 404;
  // Words the server never received stay on screen, whatever has become of the document there.
  const unsentHere = pending > 0;
  const gone = metaMissing || blockedCode === 4404;
  if (gone && !unsentHere) {
    body = (
      <SheetMessage
        title="This document isn’t available"
        actions={<StateLink to={`/w/${workspaceId}`}>Back to documents</StateLink>}
      >
        It may have been deleted, or you may no longer have access to it.
      </SheetMessage>
    );
  } else if (info?.deletedAt || blockedCode === 4410) {
    body = (
      <SheetMessage
        title="This document is in the trash"
        actions={
          can(role, 'doc.untrash') ? (
            <Button variant="primary" onClick={untrash}>
              Restore from trash
            </Button>
          ) : null
        }
      >
        {can(role, 'doc.untrash') ? 'Restore it to open and edit it again.' : 'Ask an editor to restore it.'}
        {unsentHere &&
          (hasStorage
            ? ` This device still has ${pendingPhrase} the server never received. They are sent once the document is restored.`
            : ` This tab still has ${pendingPhrase} the server never received. Keep it open until the document is restored.`)}
      </SheetMessage>
    );
  } else if (phase === 'locked' || phase === 'moved') {
    body = <LockedState moved={phase === 'moved'} onTakeOver={takeOver} workspaceId={workspaceId} />;
  } else if (!session) {
    body = <LoadingSheet />;
  } else if (!hasOpened(state)) {
    body = state.connection === 'offline' ? <NotOnDeviceState workspaceId={workspaceId} /> : <LoadingSheet />;
  }
  const ready = !body;

  const historyPanel = (onPick) => (
    <HistoryPanel
      docId={docId}
      role={role}
      online={online}
      selectedId={version?.id}
      onSelect={onPick}
      onClose={() => setPanel(null)}
    />
  );

  const menuItems = [
    ...(canOrganize && info
      ? [
          {
            key: 'pin',
            label: info.pinned ? 'Unpin from top of list' : 'Pin to top of list',
            icon: info.pinned ? PinOff : Pin,
            onSelect: togglePin,
            disabled: !online,
            hint: online ? undefined : 'Needs a connection',
          },
        ]
      : []),
    {
      key: 'link',
      label: 'Copy link',
      icon: Link2,
      onSelect: async () => {
        if (await copyText(window.location.href)) announce('Link copied.');
        else announce('This browser didn’t allow copying. Copy the address from the address bar.', { urgent: true });
      },
    },
    { key: 'download', label: 'Download as HTML', icon: Download, onSelect: () => editor && downloadHtml(editor, title), disabled: !editor, hint: editor ? undefined : 'Not open yet' },
    ...(can(role, 'doc.trash')
      ? [
          { separator: true },
          { key: 'trash', label: 'Move to trash…', icon: Trash2, danger: true, onSelect: () => setConfirmTrash(true), disabled: !online, hint: online ? undefined : 'Needs a connection' },
        ]
      : []),
  ];

  // The side panel sticks just below the app header and the document bar (plus its toolbar row).
  // Its room is kept while the document loads, so the page doesn't drop when the tools arrive.
  // A viewer's note takes the same row, so nothing moves when it arrives or a role changes.
  const barRow = !version && (ready ? canEdit || !role || role === 'viewer' : body.type === LoadingSheet);
  const stickyTop = barRow ? 'calc(3.5rem + 6.2rem)' : 'calc(3.5rem + 3.1rem)';

  // What the browser itself brings into view (the cursor on an arrow key, a focused link) also
  // stops short of the bars at the top.
  useEffect(() => {
    const { style } = window.document.documentElement;
    style.scrollPaddingTop = version ? '' : `calc(${stickyTop} + 1.5rem)`; // the version viewer has its own
    return () => (style.scrollPaddingTop = '');
  }, [stickyTop, version]);

  const downloadAction = editor && (
    <Button size="sm" onClick={() => downloadHtml(editor, title)}>
      Download what’s on this device
    </Button>
  );

  const dismissNotice = () => {
    setNotice(null);
    if (byKeyboard()) editor?.commands.focus(); // back to the writing
  };
  const openHistory = () => {
    setNotice(null);
    setPanel('history');
    historyButton.current?.focus(); // the note is gone, and this button closes the history again
  };

  return (
    <main id="main" className="flex min-h-full flex-col">
      {/* In a short window (a phone on its side) the title's row slides under the header; the tools stay. */}
      <div data-doc-bar className="sticky top-14 z-10 border-b border-rule bg-desk [@media(max-height:28rem)]:top-0 [@media(max-height:28rem)]:sm:top-2">
        <div className="flex h-14 items-center gap-1 px-1 sm:h-12 sm:gap-2 sm:px-4">
          <Link
            to={`/w/${workspaceId}`}
            className="grid h-11 w-10 sm:h-10 flex-none place-items-center rounded-md text-ink hover:bg-ink/6 active:bg-ink/10 lg:hidden"
            aria-label="Back to documents"
          >
            <ArrowLeft aria-hidden="true" size={19} />
          </Link>
          {/* On a phone the status sits under the title, so neither is cut short. There the button
              covers them both, with its words at the bottom. */}
          <div className="relative flex h-full min-w-0 flex-1 flex-col items-start pt-1.5 sm:flex-row sm:items-center sm:gap-2 sm:pt-0">
            <p data-doc-bar-title dir="auto" title={title || undefined} className="w-full truncate font-writing font-semibold leading-snug sm:w-auto">
              {title === null ? '\u00a0' : title || 'Untitled'}
            </p>
            {summary && (
              <button
                type="button"
                onClick={showCopies}
                aria-label={`Sync status: ${summary.headline}. Show copies`}
                className="absolute inset-x-0 inset-y-1 flex items-end gap-1.5 rounded-md pb-0.5 focus-visible:-outline-offset-2 sm:static sm:h-10 sm:flex-none sm:items-center sm:gap-2 sm:px-2 sm:pb-0 sm:hover:bg-ink/6 sm:active:bg-ink/10"
              >
                <RegistrationMark state={mark} size={20} />
                <span
                  className={`truncate text-sm font-semibold max-[24rem]:text-xs ${
                    summary.mark === 'fault' ? 'text-correction' : !summary.safe ? 'text-caution' : slipped ? 'text-carbon' : 'text-ink'
                  }`}
                >
                  {summary.headline}
                </span>
              </button>
            )}
          </div>
          <PresenceStack people={people} />
          <Button
            ref={historyButton}
            variant="tool"
            size="tool"
            onClick={() => setPanel(panel === 'history' ? null : 'history')}
            aria-label="History"
            aria-pressed={panel === 'history'}
            className="flex-none"
            disabled={!ready}
          >
            <History aria-hidden="true" size={17} />
            <span className="hidden sm:inline">History</span>
          </Button>
          <Menu
            label="Document actions"
            items={menuItems}
            trigger={
              <button type="button" aria-label="Document actions" className="grid h-11 w-10 sm:h-10 flex-none place-items-center rounded-md text-ink hover:bg-ink/6 active:bg-ink/10">
                <MoreHorizontal aria-hidden="true" size={19} />
              </button>
            }
          />
        </div>
        {/* The editor's formatting toolbar is portalled here so it stays in the sticky bar. */}
        <div ref={setToolbarTarget} className={barRow ? 'min-h-[3.0625rem] border-t border-rule/70' : 'hidden'}>
          {barRow && !(ready && canEdit) && role === 'viewer' && (
            <p className="flex min-h-12 items-center px-3 text-sm text-graphite sm:px-4">You’re a viewer in this workspace: read only.</p>
          )}
        </div>
      </div>

      <div className={`grid flex-1 ${wide ? 'grid-cols-[minmax(0,1fr)_20rem]' : ''}`}>
        {/* Clipped: a collaborator's name must never make the page scroll sideways. */}
        <div className="min-w-0 overflow-x-clip px-3 pb-16 pt-4 sm:px-6">
          {ready && (
            <div className="mx-auto flex max-w-[46rem] flex-col gap-3">
              {state.readOnlyRejected && (
                <Notice tone="error" role="alert" title="Your edits can’t be saved" action={downloadAction}>
                  Your role is now viewer, so the {pendingPhrase} on this device can’t reach the server. They stay here until you
                  download them or an owner makes you an editor again.
                </Notice>
              )}
              {(blockedCode === 4403 || gone) && (
                <Notice
                  tone="error"
                  role="alert"
                  title={gone ? 'This document isn’t available any more' : 'Your access to this workspace was removed'}
                  action={downloadAction}
                >
                  {unsentHere ? `${pendingPhrase} on this device can’t be sent.` : 'This copy will no longer update.'}
                </Notice>
              )}
            </div>
          )}

          {body}
          {ready && version && (
            <VersionViewer key={version.id} docId={docId} version={version} role={role} online={online} onClose={() => setVersion(null)} />
          )}
          {ready && (
            <article
              className={`relative mx-auto mt-3 max-w-[46rem] rounded-sheet bg-sheet px-6 py-10 shadow-sheet sm:px-14 sm:py-14 ${version ? 'hidden' : ''}`}
            >
              <DocumentEditor
                session={session}
                user={auth.user}
                canEdit={canEdit}
                onReady={setEditor}
                focusTitle={Boolean(location.state?.focusTitle)}
                toolbarTarget={toolbarTarget}
              />
            </article>
          )}
        </div>

        {wide && summary && (
          <aside className="sticky overflow-y-auto border-l border-rule p-5" style={{ top: stickyTop, height: `calc(100dvh - ${stickyTop})` }}>
            {panel === 'history' && ready ? historyPanel(setVersion) : <CopiesPanel summary={summary} state={state} people={people} slipped={slipped} />}
          </aside>
        )}
      </div>

      {!wide && summary && (
        <Dialog open={panel === 'copies'} onClose={() => setPanel(null)} title="Copies of this document">
          <CopiesPanel summary={summary} state={state} people={people} slipped={slipped} />
        </Dialog>
      )}
      {!wide && ready && (
        <Dialog open={panel === 'history'} onClose={() => setPanel(null)} title="History" size="lg" placement="top">
          {/* As tall as its list, up to a limit; the top stays put when the versions arrive. */}
          <div className="flex max-h-[65dvh] min-h-[min(16rem,65dvh)] flex-col [&>section]:min-h-0">
            {historyPanel((next) => {
              setVersion(next);
              setPanel(null);
            })}
          </div>
        </Dialog>
      )}

      {notice && ready && (
        <StandingNote
          title={notice.kind === 'recovered' ? 'Some of the text you wrote offline is gone' : `${notice.by?.name ?? 'Someone'} restored an earlier version`}
          actions={
            <>
              <Button size="sm" variant="quiet" onClick={dismissNotice}>
                Dismiss
              </Button>
              <Button size="sm" onClick={openHistory}>
                Open history
              </Button>
            </>
          }
        >
          {notice.kind === 'restored'
            ? can(role, 'history.restore')
              ? 'To undo it, restore “Before restoring…” from History.'
              : 'The text from before is in History.'
            : `The passage it was in had been deleted. ${whereKept(notice, auth.user.name)}`}
        </StandingNote>
      )}

      <Dialog
        open={confirmTrash}
        onClose={() => setConfirmTrash(false)}
        title="Move this document to the trash?"
        description="Everyone in the workspace loses access to it until an editor restores it from the trash."
        size="sm"
      >
        <div className="flex justify-end gap-2">
          <Button data-autofocus variant="quiet" onClick={() => setConfirmTrash(false)}>
            Keep it
          </Button>
          {/* Room for the busy mark, so its neighbour stays put. */}
          <Button variant="danger" className="min-w-40" onClick={moveToTrash} busy={trashing}>
            Move to trash
          </Button>
        </div>
      </Dialog>
    </main>
  );
}
