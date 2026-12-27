import { ChevronRight } from 'lucide-react';
import { clockTime } from '../../lib/time.js';
import { hasOpened } from '../../sync/status.js';
import { useCalm } from '../../sync/useCalm.js';
import { usePeopleSlipped } from '../../sync/useSlipped.js';
import { CopyKey, Pile } from '../../ui/Pile.jsx';
import { PlyChip } from '../../ui/Ply.jsx';

const TONE_TEXT = { away: 'text-caution', error: 'text-correction', none: 'text-caution' };

/** Where one copy stands: whose it is, in full, then how it is. The same two lines for every copy. */
function Standing({ who, children, tone, detail }) {
  return (
    <li>
      <div className="flex min-w-0 items-center gap-2 font-semibold [&_.truncate]:whitespace-normal [&_.truncate]:[overflow-wrap:anywhere]">{who}</div>
      <p className={`pl-6 text-sm tabular-nums ${TONE_TEXT[tone] ?? 'text-graphite'}`}>{children}</p>
      {detail && <p className="pl-6 text-sm text-graphite">{detail}</p>}
    </li>
  );
}

/** The answer when it is a collaborator whose edits are not here yet. */
function othersVerdict(out, viewing) {
  const who = out.length === 1 ? out[0].name : `${out.length} people`;
  return {
    title: `${who} ${out.length === 1 ? 'has' : 'have'} edits still on the way`,
    detail: viewing ? 'They appear here once the server has them.' : 'Yours are stored.',
  };
}

const CONNECTION = {
  idle: 'Not started',
  connecting: 'Connecting',
  handshaking: 'Comparing copies',
  connected: 'Connected',
  waiting: 'Waiting to retry',
  offline: 'Offline',
  blocked: 'Closed by the server',
};

/**
 * Answers "is my writing safe, and does everyone have it?": first as a picture and a sentence, then
 * copy by copy. The first block keeps room for its longest ordinary answer, so nothing below moves
 * when the answer changes.
 */
export function CopiesPanel({ summary: given, state, people: present, slipped, diagnostics = true }) {
  const summary = useCalm(given, slipped);
  const people = usePeopleSlipped(present);
  const out = people.filter((person) => person.slipped);
  const { title, detail } = summary.mark === 'register' && out.length > 0 ? othersVerdict(out, state.role === 'viewer') : summary.verdict;

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="copies-heading" className="flex flex-col gap-4">
        {/* In a dialog its title already says this. */}
        <h2 id="copies-heading" tabIndex={-1} className="text-sm font-bold text-graphite [dialog_&]:sr-only">
          Copies of this document
        </h2>
        <div className="flex min-h-[7.5rem] flex-wrap items-start gap-x-5 gap-y-3">
          <Pile people={people} reachable={summary.connected} slipped={slipped} blank={!hasOpened(state)} />
          <div className="min-w-[min(9rem,100%)] flex-1">
            <p className="-mt-1 text-lg font-bold tabular-nums [overflow-wrap:anywhere]">{title}</p>
            <p className="mt-1 text-sm text-graphite">{detail}</p>
            {slipped && (
              <p className="mt-1 text-sm text-graphite">
                <span className="mr-1.5 inline-block h-3.5 w-1 translate-y-0.5 rounded-full bg-wet" role="img" aria-label="A violet line" />
                marks them in the page.
              </p>
            )}
          </div>
        </div>
        <ul className="flex flex-col gap-3">
          <Standing who={<><CopyKey of="device" slipped={slipped} reachable={summary.connected} /> This device</>} tone={summary.device.tone} detail={summary.device.detail}>
            {summary.device.label}
          </Standing>
          <Standing who={<><CopyKey of="server" reachable={summary.connected} /> Server</>} tone={summary.server.tone}>
            {summary.server.label}
          </Standing>
        </ul>
      </section>

      <section aria-labelledby="present-heading" className="flex flex-col gap-3">
        <h2 id="present-heading" className="text-sm font-bold text-graphite">
          Here now
        </h2>
        {people.length === 0 ? (
          <p className="text-sm text-graphite">{summary.connected ? 'No one else has this document open.' : 'You see who’s here when you’re connected.'}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {people.map((person) => (
              <Standing key={person.id} who={<PlyChip person={person} />}>
                {person.slipped ? 'Has edits still on the way' : `${person.role === 'viewer' ? 'Reading' : 'Editing'}${person.tabs > 1 ? ` in ${person.tabs} windows` : ''}`}
              </Standing>
            ))}
          </ul>
        )}
      </section>

      {diagnostics && (
        <details className="group text-sm">
          <summary className="-my-2 flex min-h-11 w-fit list-none items-center gap-1 rounded-md text-graphite hover:text-ink [&::-webkit-details-marker]:hidden">
            <ChevronRight aria-hidden="true" size={16} className="group-open:rotate-90" />
            Connection details
          </summary>
          <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 pb-2 pl-5 tabular-nums">
            <dt className="text-graphite">Connection</dt>
            <dd>{CONNECTION[state.connection] ?? state.connection}</dd>
            <dt className="text-graphite">Edits made here</dt>
            <dd>{state.localVersion.toLocaleString()}</dd>
            <dt className="text-graphite">Saved on this device</dt>
            <dd>{state.savedVersion.toLocaleString()}</dd>
            <dt className="text-graphite">Stored on the server</dt>
            <dd>{state.durableVersion.toLocaleString()}</dd>
            <dt className="text-graphite">Last confirmation</dt>
            <dd>
              {state.lastServerContactAt ? clockTime(state.lastServerContactAt) : 'None yet'}
              {state.lastAckLatencyMs !== null && `, after ${state.lastAckLatencyMs.toLocaleString()} ms`}
            </dd>
            <dt className="text-graphite">Lost connections</dt>
            <dd>{state.reconnects}</dd>
          </dl>
        </details>
      )}
    </div>
  );
}
