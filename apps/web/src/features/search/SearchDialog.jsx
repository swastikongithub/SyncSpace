import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Search } from 'lucide-react';
import { LIMITS } from '@syncspace/shared/limits';
import { useAuth } from '../../app/auth.jsx';
import { useLocalData } from '../../app/local-data.jsx';
import { useOnline } from '../../lib/online.js';
import { Button } from '../../ui/Button.jsx';
import { Dialog } from '../../ui/Dialog.jsx';
import { useWorkspaces } from '../data.js';
import { find } from './find.js';
import { Marked } from './Marked.jsx';

const SHORTEST = 2;
const ASK_AFTER_MS = 180; // of no typing
const SAY_SO_AFTER_MS = 600; // a quick answer needs no "Searching…"
const MOST = 25; // what the server sends

const documents = (count) => `${count} ${count === 1 ? 'document' : 'documents'}`;

/** What is known about the last answer, in one sentence. It names its own words: they may lag behind the box. */
function summary({ items, query, looked }, online) {
  const found = items.length;
  if (looked === 0) return `${online ? 'SyncSpace can’t be reached' : 'You’re offline'}, and no documents are kept on this device to look through.`;
  if (looked !== undefined) {
    const where = `${online ? 'SyncSpace can’t be reached' : 'You’re offline'}, so this looks only at the titles of ${
      looked === 1 ? 'the one document' : `the ${looked} documents`
    } on this device.`;
    return found > 0 ? where : `${where} None match “${query}”.`;
  }
  if (found === 0) return `No documents match “${query}”.`;
  if (found >= MOST) return `The ${MOST} most recently edited documents that match “${query}”.`;
  return `${documents(found)} ${found === 1 ? 'matches' : 'match'} “${query}”.`;
}

/** Mounted each time the dialog opens, so it always starts empty. */
function SearchPanel({ onClose, workspaceId }) {
  const navigate = useNavigate();
  const { store } = useLocalData();
  const { status: session } = useAuth();
  const online = useOnline();
  const workspaces = useWorkspaces();
  const [query, setQuery] = useState('');
  // The last answer. It stays, with its own words marked, until the answer for the words now in
  // the box is here, so results neither flicker nor vanish while someone types.
  const [answer, setAnswer] = useState(null);
  const [slow, setSlow] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState(0);
  // Small until there is something to list. From then on it keeps one height, whatever is typed.
  const [tall, setTall] = useState(false);
  const listId = useId();
  const list = useRef(null);
  const text = query.trim();
  const searchable = text.length >= SHORTEST;
  // Asked again when the words change, and when signing in or a connection may change the answer.
  const question = [text, session, online, attempt].join('\n');

  useEffect(() => {
    if (!searchable) return undefined;
    const request = new AbortController();
    const ask = setTimeout(async () => {
      const found = await find(text, { store, signal: request.signal });
      // Another question has been asked since: this answer is never shown over a newer one.
      if (request.signal.aborted) return;
      setAnswer({ ...found, query: text, question });
      setActive(0);
      if (found.items.length > 0) setTall(true);
    }, ASK_AFTER_MS);
    const late = setTimeout(() => setSlow(question), SAY_SO_AFTER_MS);
    return () => {
      clearTimeout(ask);
      clearTimeout(late);
      request.abort();
    };
  }, [question, searchable, text, store]);

  const current = answer?.question === question;
  const items = answer
    ? [...answer.items].sort((a, b) => Number(b.workspaceId === workspaceId) - Number(a.workspaceId === workspaceId))
    : [];
  const nameOf = (id) => workspaces.data?.find((workspace) => workspace.id === id)?.name;

  function type(value) {
    setQuery(value);
    if (value.trim().length < SHORTEST) setAnswer(null);
  }

  function go(item) {
    onClose();
    navigate(`/w/${item.workspaceId}/d/${item.id}`);
  }

  // Moving through the results with the arrow keys keeps the chosen one in view.
  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active, answer]);

  function onKeyDown(event) {
    // Enter also accepts a word being composed (Japanese, Chinese, Korean).
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => Math.max(0, Math.min(index + 1, items.length - 1)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      // Only a result for the words in the box: never one that is about to be replaced.
      if (current && items[active]) go(items[active]);
    }
  }

  return (
    <div className={`flex flex-col gap-3 ${tall ? 'h-[clamp(15rem,calc(100dvh-14rem),28rem)]' : ''}`}>
      <div className="relative flex-none">
        <Search aria-hidden="true" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-graphite" />
        <input
          data-autofocus
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={items.length > 0}
          aria-controls={listId}
          aria-activedescendant={items[active] ? `${listId}-${active}` : undefined}
          aria-label="Search titles and text"
          value={query}
          maxLength={LIMITS.searchQueryMax}
          onChange={(event) => type(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Search titles and text"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="go"
          className="h-12 w-full rounded-md border border-rule-strong bg-sheet pl-10 pr-3 text-base placeholder:text-graphite"
        />
      </div>
      <p className={`flex-none text-sm ${tall ? '' : 'min-h-[2lh] sm:min-h-[1lh]'} text-graphite [overflow-wrap:anywhere]`} role="status">
        {!searchable
          ? 'Type at least two characters to search all your workspaces.'
          : !current && slow === question
            ? 'Searching…'
            : answer && (answer.failure ?? summary(answer, online))}
      </p>
      {answer?.failure && current && (
        <Button size="sm" className="self-start" onClick={() => setAttempt((count) => count + 1)}>
          Try again
        </Button>
      )}
      <ul
        ref={list}
        id={listId}
        role="listbox"
        aria-label="Results"
        aria-busy={searchable && !current}
        className="-mx-2 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overscroll-contain px-2 pb-1"
      >
        {items.map((item, index) => (
          <li
            key={item.id}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === active}
            onClick={() => go(item)}
            // Moving, not entering: a list scrolled by the arrow keys passes under a resting mouse.
            onPointerMove={() => index !== active && setActive(index)}
            className={`cursor-pointer rounded-md px-3 py-2.5 ${index === active ? 'bg-carbon-wash outline-2 -outline-offset-2 outline-carbon' : ''}`}
          >
            <p className="font-writing font-[620] [overflow-wrap:anywhere]">
              {item.title ? <Marked text={item.title} query={answer.query} /> : <span className="text-graphite">Untitled</span>}
            </p>
            {item.snippet && (
              <p className="line-clamp-2 text-sm text-graphite [overflow-wrap:anywhere]">
                <Marked text={item.snippet} query={answer.query} />
              </p>
            )}
            {/* Said only when it isn't the workspace you are in. */}
            {item.workspaceId !== workspaceId && nameOf(item.workspaceId) && (
              <p className="text-sm text-graphite">
                In <span className="font-semibold">{nameOf(item.workspaceId)}</span>
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Search across every workspace you belong to; falls back to titles saved on this device offline. */
export function SearchDialog({ open, onClose, workspaceId }) {
  return (
    <Dialog open={open} onClose={onClose} title="Search documents" size="lg" placement="top">
      <SearchPanel onClose={onClose} workspaceId={workspaceId} />
    </Dialog>
  );
}
