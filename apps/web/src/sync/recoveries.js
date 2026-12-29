// A collaborator's deletion wins over offline edits inside what it deleted. The text as it was
// before that merge is kept: on this device first, then in the document's History.
import { api } from '../lib/api.js';
import { invalidate } from '../lib/resource.js';

const upload = (docId, state) =>
  api.postBytes(`/documents/${docId}/versions/recovered`, state, { headers: { 'X-SyncSpace-Label': 'Offline copy before merge' } });

let queue = Promise.resolve(); // one at a time, so that none is sent twice

/** Sends the copies of this document that are still only on this device. Rejects if one can't be sent. */
export function sendRecoveries(store, docId) {
  const run = queue.then(async () => {
    let failure = null;
    for (const { key, state, uploaded } of await store.listRecoveries(docId)) {
      if (uploaded) continue;
      try {
        await upload(docId, state);
        await store.markRecoveryUploaded(key);
        invalidate(`versions:${docId}`);
      } catch (error) {
        failure = error;
      }
    }
    if (failure) throw failure;
  });
  queue = run.catch(() => {});
  return run;
}

/** Keeps the text from before a merge. Resolves to where it now is: { stored, uploaded }. */
export async function keepRecovery(store, docId, state) {
  const key = store ? await store.addRecovery(docId, state).catch(() => null) : null;
  const sent = key === null ? upload(docId, state) : sendRecoveries(store, docId);
  const uploaded = await sent.then(
    () => true,
    () => false,
  );
  return { stored: uploaded || key !== null, uploaded };
}
