import { useState } from 'react';
import { NetworkError } from '../../lib/api.js';
import { useOnline } from '../../lib/online.js';
import { Button } from '../../ui/Button.jsx';
import { Notice } from '../../ui/Notice.jsx';

/** When something that needs the server arrives by itself (see useRetryOnline). */
export const whenItComes = (online) => (online ? 'as soon as the server answers' : 'when you’re back online');

/**
 * Stands where a list would be, when there is neither an answer from the server nor a copy here.
 * `offline` is the title without a connection, `failed` the title when the server refused, and
 * `why` what to know about this list besides.
 */
export function NotLoaded({ resource, offline, failed, why = '' }) {
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const unreachable = resource.error instanceof NetworkError;

  async function again() {
    setBusy(true);
    await resource.reload({ quiet: true });
    setBusy(false);
  }

  return (
    <Notice
      tone={unreachable ? 'caution' : 'error'}
      role={unreachable ? 'status' : 'alert'}
      title={unreachable ? offline : failed}
      action={
        (online || !unreachable) && (
          <Button onClick={again} busy={busy} busyLabel="Trying…">
            Try again
          </Button>
        )
      }
    >
      {unreachable ? `${why} ${online ? 'The server can’t be reached. ' : ''}The list appears here ${whenItComes(online)}.` : resource.error.message}
    </Notice>
  );
}
