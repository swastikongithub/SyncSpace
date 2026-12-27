// The landing page's demo: two devices and a server, real Yjs replicas in the page
// (lib/replica-network.js). Each device can be taken offline; its edits wait on it and merge when
// it reconnects.
import { useEffect, useReducer, useRef, useState } from 'react';
import * as Y from 'yjs';
import { unsentRanges } from '../../lib/replica-network.js';
import { useAnnounce } from '../../ui/Announcer.jsx';
import { Button } from '../../ui/Button.jsx';
import { useRegister } from '../../ui/motion.js';

/** Enough to play with, and what fits on the table's page. */
const DEMO_MAX = 280;

/** A <textarea> bound to a Y.Text, keeping the caret steady while remote edits arrive. */
function ReplicaText({ ytext, label, id }) {
  const [value, setValue] = useState(() => ytext.toString());
  const ref = useRef(null);

  useEffect(() => {
    const observer = (event, transaction) => {
      if (transaction.origin === 'input') return;
      const element = ref.current;
      let start = element?.selectionStart ?? 0;
      let end = element?.selectionEnd ?? 0;
      let index = 0;
      for (const op of event.delta) {
        if (op.retain) index += op.retain;
        else if (op.insert) {
          const length = op.insert.length;
          if (index < start) start += length;
          if (index < end) end += length;
          index += length;
        } else if (op.delete) {
          if (index < start) start = Math.max(index, start - op.delete);
          if (index < end) end = Math.max(index, end - op.delete);
        }
      }
      setValue(ytext.toString());
      requestAnimationFrame(() => {
        if (element && document.activeElement === element) element.setSelectionRange(start, end);
      });
    };
    ytext.observe(observer);
    return () => ytext.unobserve(observer);
  }, [ytext]);

  function onChange(event) {
    const next = event.target.value;
    const previous = ytext.toString();
    let prefix = 0;
    while (prefix < previous.length && prefix < next.length && previous[prefix] === next[prefix]) prefix += 1;
    let suffix = 0;
    while (
      suffix < previous.length - prefix &&
      suffix < next.length - prefix &&
      previous[previous.length - 1 - suffix] === next[next.length - 1 - suffix]
    ) {
      suffix += 1;
    }
    ytext.doc.transact(() => {
      const removed = previous.length - prefix - suffix;
      if (removed > 0) ytext.delete(prefix, removed);
      const inserted = next.slice(prefix, next.length - suffix);
      if (inserted) ytext.insert(prefix, inserted);
    }, 'input');
    setValue(next);
  }

  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        id={id}
        ref={ref}
        value={value}
        onChange={onChange}
        rows={2}
        maxLength={DEMO_MAX}
        className="field-sizing-content min-h-[4.9rem] w-full resize-none rounded-md border border-rule-strong bg-transparent px-3 py-2 font-writing text-[1.0625rem] leading-relaxed text-ink hover:border-ink"
      />
    </>
  );
}

function Device({ network, device, name, shortName, colour }) {
  const online = network.online[device];
  const unsent = network.unsent[device];
  const announce = useAnnounce();
  const slipped = !online && unsent > 0;
  const sheet = useRegister(slipped ? 10 : 0, slipped ? -6 : 0);
  const status = online ? 'In step with the server' : slipped ? 'Offline: your changes are only here' : 'Offline';
  const ytext = network.docs[device].getText('page');
  const waiting = slipped ? unsentRanges(ytext, Y.encodeStateVector(network.docs.server)).map(([from, to]) => ytext.toString().slice(from, to).trim()).filter(Boolean) : [];
  return (
    <div ref={sheet} className="flex flex-col gap-3 rounded-sheet bg-sheet p-4 shadow-sheet">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="font-bold">{name}</p>
        <p className="text-sm" style={{ color: slipped ? colour : 'var(--graphite)' }}>
          {status}
        </p>
      </div>
      <ReplicaText key={network.generation} id={`demo-${device}`} ytext={ytext} label={`${name} copy of the page`} />
      {/* Its room is kept, so typing the first word offline moves nothing. */}
      {!online && (
        <p className="min-h-6 [overflow-wrap:anywhere]">
          {waiting.length > 0 && (
            <>
              Not sent yet: <span className="font-writing" style={{ color: colour }}>{waiting.join(' … ')}</span>
            </>
          )}
        </p>
      )}
      <Button
        size="sm"
        variant={online ? 'outline' : 'primary'}
        className="h-auto min-h-11 self-start whitespace-normal py-2 sm:min-h-10"
        onClick={() => {
          network.setOnline(device, !online);
          announce(online ? `${name} is offline. Edits stay on it.` : `${name} reconnected. Its copy merged with the server.`, { visible: false });
        }}
      >
        {online ? `Take ${shortName} offline` : `Reconnect ${shortName}`}
      </Button>
    </div>
  );
}

/**
 * @param {{ network: ReturnType<typeof import('../../lib/replica-network.js').createReplicaNetwork> }} props
 *   the landing page owns the replicas, because it also draws them on its light table
 */
export default function ReplicaDemo({ network }) {
  const [, rerender] = useReducer((n) => n + 1, 0);
  useEffect(() => network.subscribe(rerender), [network]);
  return (
    <div className="grid gap-4 sm:grid-cols-2 sm:items-start lg:grid-cols-1">
      <Device network={network} device="laptop" name="Your laptop" shortName="your laptop" colour="var(--carbon)" />
      <Device network={network} device="phone" name="Ana’s phone" shortName="Ana’s phone" colour="var(--ply-rose-ink)" />
      <p className="text-graphite sm:col-span-full">
        The server has: <span id="demo-server" className="font-writing text-ink">{network.text('server')}</span>
      </p>
    </div>
  );
}
