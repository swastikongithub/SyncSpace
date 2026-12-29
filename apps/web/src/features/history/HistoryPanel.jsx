import { useState } from 'react';
import { X } from 'lucide-react';
import { can } from '@syncspace/shared/roles';
import { api, NetworkError } from '../../lib/api.js';
import { invalidate } from '../../lib/resource.js';
import { clockTime } from '../../lib/time.js';
import { useAfter, useLasting } from '../../lib/use-after.js';
import { useAnnounce } from '../../ui/Announcer.jsx';
import { Button } from '../../ui/Button.jsx';
import { plyClass } from '../../ui/Ply.jsx';
import { RegistrationMark } from '../../ui/RegistrationMark.jsx';
import { SteadyLabel } from '../../ui/SteadyLabel.jsx';
import { useVersions } from '../data.js';
import { rememberPlace } from './place.js';
import { AUTOMATIC_KEPT, dayName, describeVersion, groupByDay, LISTED, wordCount } from './versions.js';

/** One version: a sheet in the colour of whoever kept it (plain when nobody did), what it is, and when. */
function VersionRow({ version, selected, onSelect }) {
  const { title, named, detail } = describeVersion(version);
  const by = version.kind === 'auto' ? null : version.createdBy;
  return (
    <li className="border-b border-rule last:border-b-0">
      <button
        type="button"
        data-version={version.id}
        onClick={onSelect}
        aria-current={selected ? 'true' : undefined}
        className={`flex w-full flex-wrap items-start gap-2 rounded-md px-2 py-2.5 text-left ${selected ? 'bg-carbon-wash' : 'hover:bg-ink/5 active:bg-ink/10'}`}
      >
        <span
          aria-hidden="true"
          className={`mt-0.5 h-5 w-4 flex-none rounded-sheet border ${by ? `border-ply-ink/45 bg-ply ${plyClass(by.ply)}` : 'border-rule-strong bg-desk-raised'}`}
        />
        <span className="w-0 min-w-[min(8rem,75%)] flex-1">
          <span className={`block [overflow-wrap:anywhere] ${named ? 'font-writing' : ''} ${version.kind === 'auto' ? '' : 'font-semibold'}`}>{title}</span>
          <span className="block text-sm text-graphite [overflow-wrap:anywhere]">
            {/* Isolated, so a name written right to left doesn't pull the number into itself. */}
            {detail}
            <bdi>, {wordCount(version)}</bdi>
          </span>
        </span>
        <span className="flex-none pt-0.5 text-sm tabular-nums text-graphite">{clockTime(version.createdAt)}</span>
      </button>
    </li>
  );
}

/** The list's shape while it is on its way; nothing at all if it comes quickly. */
function LoadingRows() {
  const show = useAfter(400);
  return (
    <div aria-busy="true">
      <p className="sr-only">Loading the versions…</p>
      {show && (
        <div aria-hidden="true" className="flex flex-col gap-5 px-2 pt-9">
          {['w-3/5', 'w-2/5', 'w-1/2'].map((width) => (
            <div key={width} className="flex gap-2">
              <span className="h-5 w-4 flex-none rounded-sheet border border-rule" />
              <span className="flex flex-1 flex-col gap-2 pt-1">
                <span className={`h-3.5 rounded-sheet bg-ink/8 ${width}`} />
                <span className="h-3 w-4/5 rounded-sheet bg-ink/5" />
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SaveVersion({ docId, online }) {
  const announce = useAnnounce();
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const slow = useLasting(saving, 400);

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await api.post(`/documents/${docId}/versions`, { label });
      setLabel('');
      invalidate(`versions:${docId}`);
      announce('Version saved.');
    } catch (error) {
      announce(error instanceof NetworkError ? 'The version wasn’t saved: the server can’t be reached.' : error.message, { urgent: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-2">
      <label htmlFor="version-label" className="text-sm font-semibold">
        Name this version <span className="font-normal text-graphite">(optional)</span>
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="version-label"
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          maxLength={80}
          autoComplete="off"
          placeholder="e.g. Sent to tutor"
          aria-describedby={online ? undefined : 'version-offline'}
          className="h-11 w-0 min-w-[7rem] flex-1 rounded-md border border-rule-strong bg-sheet px-3 text-base placeholder:text-graphite hover:border-ink focus-visible:border-carbon sm:h-10"
        />
        <Button type="submit" size="sm" aria-disabled={slow || undefined} disabled={!online}>
          <SteadyLabel
            show={slow ? 'busy' : 'save'}
            labels={{
              save: 'Save version',
              busy: (
                <>
                  <RegistrationMark state="sending" size={18} />
                  <span className="sr-only">Saving…</span>
                </>
              ),
            }}
          />
        </Button>
      </div>
      {!online && (
        <p id="version-offline" className="text-sm text-graphite">
          Versions are kept on the server, so saving one needs a connection.
        </p>
      )}
    </form>
  );
}

export function HistoryPanel({ docId, role, selectedId, onSelect, onClose, online }) {
  const versions = useVersions(docId);
  const canSave = can(role, 'history.snapshot');
  const list = versions.data;
  const failed = versions.status === 'error' && !list;

  return (
    <section aria-labelledby="history-heading" className="flex h-full flex-col gap-4">
      {/* In a dialog, its own title and Close button do this. */}
      <div className="flex items-center justify-between gap-2 [dialog_&]:hidden">
        <h2 id="history-heading" className="text-sm font-bold text-graphite">
          History
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close history"
          className="-my-2.5 -mr-2.5 grid h-10 w-10 place-items-center rounded-md text-graphite hover:bg-ink/6 hover:text-ink active:bg-ink/10"
        >
          <X aria-hidden="true" size={18} />
        </button>
      </div>

      {canSave && <SaveVersion docId={docId} online={online} />}

      <div className="-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {!list && !failed && <LoadingRows />}
        {failed && (
          <div role="status" className="flex flex-col items-start gap-3 px-2">
            <p className="text-graphite">
              {online ? 'The history couldn’t be loaded.' : 'The history is kept on the server. It opens here when you’re back online.'}
            </p>
            {online && (
              <Button size="sm" onClick={versions.reload}>
                Try again
              </Button>
            )}
          </div>
        )}
        {list?.length === 0 && (
          <p className="px-2 text-graphite">
            No versions yet. SyncSpace keeps one by itself during and after editing.
            {canSave && ' Save one yourself before a change you may want to take back.'}
          </p>
        )}
        {list?.length > 0 && (
          <>
            {groupByDay(list).map((group) => (
              <section key={group.day} className="mb-4">
                <h3 className="sticky top-0 bg-desk px-2 py-1.5 text-sm font-semibold text-graphite [dialog_&]:bg-sheet">{dayName(group.day)}</h3>
                <ul>
                  {group.items.map((version) => (
                    <VersionRow
                      key={version.id}
                      version={version}
                      selected={version.id === selectedId}
                      onSelect={() => {
                        if (!selectedId) rememberPlace();
                        onSelect(version);
                      }}
                    />
                  ))}
                </ul>
              </section>
            ))}
            {list.length >= LISTED && <p className="px-2 pb-2 text-sm text-graphite">Only the latest {LISTED} versions are listed.</p>}
            {list.some((version) => version.kind === 'auto') && (
              <p className="px-2 pb-2 text-sm text-graphite">
                Of the versions kept automatically, the latest {AUTOMATIC_KEPT} stay and older ones are removed. All others are kept.
              </p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
