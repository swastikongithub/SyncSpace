import { memo, useEffect, useEffectEvent, useRef } from 'react';
import { Link, useParams } from 'react-router';
import { Pin } from 'lucide-react';
import { can } from '@syncspace/shared/roles';
import { useAuth } from '../../app/auth.jsx';
import { useLocalData } from '../../app/local-data.jsx';
import { NetworkError } from '../../lib/api.js';
import { useOnline } from '../../lib/online.js';
import { clockTime, sameDay, shortDateTime, timeAgo } from '../../lib/time.js';
import { Button, ButtonLink } from '../../ui/Button.jsx';
import { Notice } from '../../ui/Notice.jsx';
import { PlyChip } from '../../ui/Ply.jsx';
import { ActivitySentence } from '../activity/describe.jsx';
import { useActivity, useDocuments, useMembers, useRetryOnline } from '../data.js';
import { NewDocumentButton } from '../documents/NewDocumentButton.jsx';
import { useWorkspaceContext } from '../shell/WorkspaceLayout.jsx';
import { COVERING_LINK, Sheet, SheetStack } from './SheetStack.jsx';

/**
 * Who changed a document last, and where its copies are. Edits that exist only here are the news
 * then, and make the server's "last edited" out of date, so they are said instead of it.
 */
function DocumentFacts({ id, document, meta, state, mine, reachable }) {
  if (state === 'slipped') {
    return (
      <p id={id} className="mt-1 text-sm font-semibold leading-5 text-carbon sm:mt-0.5">
        {meta.pending} unsent {meta.pending === 1 ? 'edit' : 'edits'} on this device
      </p>
    );
  }
  const by = document.lastEditedBy;
  return (
    <div id={id} className="mt-1 flex min-w-0 gap-x-3 text-sm leading-5 text-graphite max-[20rem]:flex-wrap sm:mt-0.5 sm:block">
      <p className={`flex min-w-0 gap-[0.28em] ${reachable ? '' : 'max-sm:order-1'}`}>
        <span className={`truncate ${reachable ? '' : 'max-sm:hidden'}`}>
          {by ? 'Edited by ' : 'Started'}
          {by && (mine ? 'you' : <bdi title={by.name}>{by.name}</bdi>)}
        </span>
        <span className="flex-none">{timeAgo(by ? document.lastEditedAt : document.createdAt)}</span>
      </p>
      {state === 'absent' && <p className="flex-none font-semibold text-caution">Not on this device</p>}
      {/* On a phone there is room for it only while it decides what can be opened. */}
      {meta && <p className={`flex-none ${reachable ? 'max-sm:hidden' : ''}`}>On this device</p>}
    </div>
  );
}

const ROW = 'px-4 sm:grid sm:grid-cols-[minmax(0,1fr)_13.5rem] sm:gap-x-8 sm:px-5';

const DocumentRow = memo(function DocumentRow({ workspaceId, document, meta, state, mine, reachable }) {
  const id = document.id;
  // The server has not seen a title written here since, so this device knows better.
  const title = (state === 'slipped' && meta.title) || document.title;
  return (
    <Sheet id={id} state={state} className={ROW}>
      {/* Two lines: a title that needs both takes the place of the first words. */}
      <div className="h-12 overflow-hidden">
        <h2 dir="auto" className={`text-left font-writing text-lg font-[620] leading-6 [overflow-wrap:anywhere] [text-wrap:wrap] ${state === 'absent' || !title ? 'text-graphite' : ''}`}>
          <Link to={`/w/${workspaceId}/d/${id}`} aria-describedby={`${id}-facts`} title={title || undefined} className={`line-clamp-2 group-hover:text-carbon ${COVERING_LINK}`}>
            {title || 'Untitled'}
          </Link>
        </h2>
        {document.excerpt && (
          <p dir="auto" className="truncate text-left text-base leading-6 text-graphite">
            {document.excerpt}
          </p>
        )}
      </div>
      <DocumentFacts id={`${id}-facts`} document={document} meta={meta} state={state} mine={mine} reachable={reachable} />
      {document.pinned && <Pin aria-label="Pinned" size={13} className="absolute left-0.5 top-5 text-graphite sm:left-1" />}
    </Sheet>
  );
});

/** The stack before its words arrive, exactly as tall as it will be. */
function LoadingStack({ count }) {
  return (
    <SheetStack aria-hidden="true">
      {/* More than any window shows at once. */}
      {Array.from({ length: Math.min(count, 24) }, (_, index) => (
        <Sheet key={index} className={ROW}>
          <div className="h-12 pt-1.5">
            <div className={`h-3 rounded-sheet bg-ink/8 ${['w-2/5', 'w-3/5', 'w-1/2'][index % 3]}`} />
            <div className="mt-3 h-2.5 w-4/5 rounded-sheet bg-ink/5" />
          </div>
          <div className="mt-1 h-5 sm:mt-0.5" />
        </Sheet>
      ))}
    </SheetStack>
  );
}

function DocumentStack({ workspaceId, documents, reachable }) {
  const { user } = useAuth();
  const { docs: local } = useLocalData();
  const unsent = (document) => local.get(document.id)?.pending > 0;
  return (
    <SheetStack slipped={documents.filter(unsent).map((document) => document.id)}>
      {documents.map((document) => {
        const meta = local.get(document.id);
        return (
          <DocumentRow
            key={document.id}
            workspaceId={workspaceId}
            document={document}
            meta={meta}
            state={unsent(document) ? 'slipped' : !meta && !reachable ? 'absent' : 'lying'}
            mine={document.lastEditedBy?.id === user?.id}
            reachable={reachable}
          />
        );
      })}
    </SheetStack>
  );
}

function ActivityFeed({ workspaceId }) {
  const activity = useActivity(workspaceId);
  useRetryOnline(activity);
  if (activity.status === 'error' && !activity.data) {
    return <p className="text-sm text-graphite">{activity.error instanceof NetworkError ? 'It appears when you’re online.' : 'It couldn’t be loaded.'}</p>;
  }
  if (!activity.data) return <p className="text-sm text-graphite">Loading…</p>;
  if (activity.data.length === 0) return <p className="text-sm text-graphite">Nothing has happened here yet.</p>;
  return (
    <ol className="flex flex-col gap-3">
      {activity.data.slice(0, 12).map((entry) => (
        <li key={entry.id} className="text-sm leading-snug">
          <p className="line-clamp-3">
            <ActivitySentence entry={entry} workspaceId={workspaceId} />
          </p>
          <p className="text-graphite">{timeAgo(entry.data?.lastAt ?? entry.createdAt)}</p>
        </li>
      ))}
    </ol>
  );
}

const PEOPLE_SHOWN = 6;

function People({ workspace, role }) {
  const members = useMembers(workspace.id);
  useRetryOnline(members);
  const count = members.data?.length ?? workspace.memberCount;
  const shown = Math.min(count, PEOPLE_SHOWN);
  return (
    <section aria-labelledby="people-heading">
      <h2 id="people-heading" className="mb-3 text-sm font-bold text-graphite">
        {count === 1 ? '1 person' : `${count} people`}
      </h2>
      {members.status === 'error' && !members.data ? (
        <p className="text-sm text-graphite">{members.error instanceof NetworkError ? 'Their names appear when you’re online.' : 'Their names couldn’t be loaded.'}</p>
      ) : (
        // Their places are kept while the names load, so nothing below moves.
        <ul aria-busy={!members.data} className="flex flex-col gap-2" style={{ minHeight: `${shown * 1.75 - 0.5}rem` }}>
          {members.data?.slice(0, PEOPLE_SHOWN).map((member) => (
            <li key={member.user.id} className="flex h-5 items-center justify-between gap-3 text-sm">
              <PlyChip person={member.user} />
              <span className="capitalize text-graphite">{member.role}</span>
            </li>
          ))}
        </ul>
      )}
      <Link to={`/w/${workspace.id}/members`} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-carbon underline-offset-2 hover:underline sm:mt-2 sm:min-h-8">
        {can(role, 'members.manage') ? 'Invite and manage people' : count > PEOPLE_SHOWN ? `See all ${count} people` : 'See everyone'}
      </Link>
    </section>
  );
}

/**
 * Edits kept on this device are sent in the background. The server works out a document's title and
 * first words a moment after storing them, so the list is asked for again after that.
 */
function useFreshAfterSync(documents) {
  const { pendingDocs } = useLocalData();
  const waiting = pendingDocs.length;
  const before = useRef(waiting);
  const reload = useEffectEvent(() => void documents.reload());
  useEffect(() => {
    const stored = waiting < before.current;
    before.current = waiting;
    if (!stored) return undefined;
    const timer = setTimeout(reload, 2500);
    return () => clearTimeout(timer);
  }, [waiting]);
}

const ROLE_NOTE = {
  owner: 'You’re an owner.',
  editor: 'You’re an editor.',
  viewer: 'You’re a viewer: you can read them, not edit.',
};

/** When a saved list was saved: the time, with the day unless that is today. */
const savedAtText = (time) => (sameDay(time, Date.now()) ? clockTime(time) : shortDateTime(time));

export function WorkspaceHome() {
  const { workspaceId } = useParams();
  const { workspace, role, fromDevice } = useWorkspaceContext();
  const documents = useDocuments(workspaceId);
  const online = useOnline();
  useRetryOnline(documents);
  useFreshAfterSync(documents);

  if (!workspace) {
    return (
      <main id="main" className="mx-auto w-full max-w-6xl px-4 py-8 text-graphite sm:px-8">
        Opening the workspace…
      </main>
    );
  }
  const list = documents.data;
  const failed = documents.status === 'error' && !list;
  const count = list ? list.length : workspace.documentCount;
  const saved = documents.source === 'device';

  return (
    <main id="main" className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)] gap-10 px-4 py-6 sm:px-8 sm:py-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-12">
      <section aria-labelledby="workspace-title" className="min-w-0">
        <h1 id="workspace-title" dir="auto" className="text-left font-writing text-2xl font-[620] tracking-[-0.01em] [overflow-wrap:anywhere] sm:text-3xl">
          {workspace.name}
        </h1>
        <div className="mb-5 mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <p className="text-graphite max-sm:w-full">
            {count} {count === 1 ? 'document' : 'documents'}
            {saved ? `, as saved on this device${documents.savedAt ? ` at ${savedAtText(documents.savedAt)}` : ''}.` : `. ${count > 0 || role !== 'viewer' ? ROLE_NOTE[role] : 'You’re a viewer.'}`}
          </p>
          <div className="-ml-3 flex flex-1 flex-wrap items-center gap-1 sm:justify-end">
            <ButtonLink to={`/w/${workspaceId}/members`} variant="quiet" size="sm" className="lg:hidden">
              Members
            </ButtonLink>
            <ButtonLink to={`/w/${workspaceId}/trash`} variant="quiet" size="sm">
              Trash
            </ButtonLink>
            {count > 0 && (
              <div className="ml-auto sm:ml-2">
                <NewDocumentButton workspaceId={workspaceId} role={role} variant="primary" />
              </div>
            )}
          </div>
        </div>

        {failed && documents.error instanceof NetworkError ? (
          <Notice tone="caution" title="This list isn’t on this device yet">
            {online ? 'The server can’t be reached. ' : ''}Your documents appear here once you’re connected.
          </Notice>
        ) : failed ? (
          <Notice tone="error" role="alert" title="The documents couldn’t be loaded" action={<Button onClick={documents.reload}>Try again</Button>}>
            {documents.error.message}
          </Notice>
        ) : count === 0 && (list || !fromDevice) ? (
          <div className="rounded-sheet bg-sheet px-5 py-6 shadow-sheet sm:px-6">
            <h2 className="text-lg font-bold">No documents yet</h2>
            <p className="mt-1 max-w-prose text-graphite">
              {can(role, 'doc.create')
                ? 'What you write is saved on this device as you type, and on the server whenever you’re connected.'
                : 'When an editor starts a document, it appears here.'}
            </p>
            <div className="mt-5 empty:hidden">
              <NewDocumentButton workspaceId={workspaceId} role={role} variant="primary" label="Start a document" />
            </div>
          </div>
        ) : list ? (
          <DocumentStack workspaceId={workspaceId} documents={list} reachable={online && !saved} />
        ) : (
          <>
            <p role="status" className="sr-only">
              Loading the documents…
            </p>
            <LoadingStack count={count} />
          </>
        )}
      </section>

      <aside className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-8 sm:max-lg:grid-cols-[repeat(2,minmax(0,1fr))] sm:max-lg:gap-12">
        <People workspace={workspace} role={role} />
        <section aria-labelledby="activity-heading">
          <h2 id="activity-heading" className="mb-3 text-sm font-bold text-graphite">
            Recent activity
          </h2>
          <ActivityFeed workspaceId={workspaceId} />
        </section>
      </aside>
    </main>
  );
}
