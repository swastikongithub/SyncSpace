// Data hooks for server resources. Lists that are useful offline (workspaces, documents) are
// saved to this user's IndexedDB catalog on every successful fetch and served from it when the
// server cannot be reached, with `source: 'device'` so the UI can say the list may be stale.
//
// Every hook waits until local data is ready (the database is open, or known to be unavailable)
// before its first load; otherwise an offline start would fail before the fallback exists.
import { useEffect, useEffectEvent, useRef } from 'react';
import { useAuth } from '../app/auth.jsx';
import { useLocalData } from '../app/local-data.jsx';
import { api, NetworkError } from '../lib/api.js';
import { useOnline } from '../lib/online.js';
import { useResource } from '../lib/resource.js';

function catalogOptions(store, catalogKey) {
  if (!store) return {};
  return {
    onData: (data) => void store.putCatalog(catalogKey, data).catch(() => {}),
    fallback: async () => {
      const entry = await store.getCatalogEntry(catalogKey);
      return entry ? { data: entry.value, savedAt: entry.savedAt } : null;
    },
  };
}

const FIRST_RETRY_MS = 5_000;
const LAST_RETRY_MS = 60_000;

/**
 * Asks again for what came from this device's saved copy or didn't load: at once when the network is
 * back. When there is a network but no answer from the server, it asks after 5 seconds, then twice as
 * long each time, up to once a minute, and only while the page can be seen.
 */
export function useRetryOnline(resource) {
  const online = useOnline();
  const { status: session, verify } = useAuth();
  const { error, source, reload } = resource;
  const unanswered = useRef(0);
  useEffect(() => {
    if (!online || !(error instanceof NetworkError)) {
      unanswered.current = 0;
      return undefined;
    }
    const timer = setInterval(() => {
      if (document.hidden) return;
      clearInterval(timer);
      unanswered.current += 1;
      void reload({ quiet: true }); // no answer is a new error, which starts the next wait
    }, Math.min(LAST_RETRY_MS, FIRST_RETRY_MS * 2 ** unanswered.current));
    return () => clearInterval(timer);
  }, [online, error, reload]);

  // The app was opened while the server was out of reach, and now it has answered: confirm the session,
  // so that the note in the header goes and edits waiting on this device are sent.
  const answered = source === 'network' && !error;
  useEffect(() => {
    if (session === 'offline' && answered) void verify();
  }, [session, answered, verify]);

  const retry = useEffectEvent(() => {
    if (resource.source === 'device' || resource.status === 'error') void resource.reload();
  });
  useEffect(() => {
    const listener = () => retry();
    window.addEventListener('online', listener);
    return () => window.removeEventListener('online', listener);
  }, []);
}

export function useWorkspaces() {
  const { store, ready } = useLocalData();
  return useResource(ready ? 'workspaces' : null, () => api.get('/workspaces').then((body) => body.workspaces), catalogOptions(store, 'workspaces'));
}

export function useWorkspace(workspaceId) {
  const { store, ready } = useLocalData();
  return useResource(
    ready && workspaceId ? `workspace:${workspaceId}` : null,
    () => api.get(`/workspaces/${workspaceId}`).then((body) => body.workspace),
    store
      ? {
          onData: (workspace) => void store.putCatalog(`workspace:${workspaceId}`, workspace).catch(() => {}),
          fallback: async () => {
            const own = await store.getCatalogEntry(`workspace:${workspaceId}`);
            if (own) return { data: own.value, savedAt: own.savedAt };
            const list = await store.getCatalogEntry('workspaces');
            const found = list?.value?.find((workspace) => workspace.id === workspaceId);
            return found ? { data: found, savedAt: list.savedAt } : null;
          },
        }
      : {},
  );
}

export function useDocuments(workspaceId, { trash = false } = {}) {
  const { store, ready } = useLocalData();
  const key = ready && workspaceId ? `docs:${workspaceId}${trash ? ':trash' : ''}` : null;
  return useResource(
    key,
    () => api.get(`/workspaces/${workspaceId}/documents${trash ? '?trash=1' : ''}`).then((body) => body.documents),
    trash ? {} : catalogOptions(store, `docs:${workspaceId}`),
  );
}

export function useDocumentMeta(docId) {
  const { store, ready } = useLocalData();
  return useResource(ready && docId ? `doc:${docId}` : null, () => api.get(`/documents/${docId}`), catalogOptions(store, `doc:${docId}`));
}

export function useMembers(workspaceId) {
  return useResource(workspaceId ? `members:${workspaceId}` : null, () =>
    api.get(`/workspaces/${workspaceId}/members`).then((body) => body.members),
  );
}

export function useInvitations(workspaceId, enabled) {
  return useResource(enabled && workspaceId ? `invitations:${workspaceId}` : null, () =>
    api.get(`/workspaces/${workspaceId}/invitations`).then((body) => body.invitations),
  );
}

export function useActivity(workspaceId) {
  return useResource(workspaceId ? `activity:${workspaceId}` : null, () =>
    api.get(`/workspaces/${workspaceId}/activity`).then((body) => body.activity),
  );
}

export function useVersions(docId, enabled = true) {
  return useResource(enabled && docId ? `versions:${docId}` : null, () =>
    api.get(`/documents/${docId}/versions`).then((body) => body.versions),
  );
}
