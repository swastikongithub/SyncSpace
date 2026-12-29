import { useCallback, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react';
import { browserNetwork, DocSyncSession } from '@syncspace/sync-client';
import { useAuth } from '../app/auth.jsx';
import { useLocalData } from '../app/local-data.jsx';
import { acquireDocLock } from '../lib/doc-lock.js';
import { claimDocument, trackTeardown } from './handoff.js';
import { keepRecovery, sendRecoveries } from './recoveries.js';

const network = typeof window !== 'undefined' ? browserNetwork(window) : null;

function socketUrl(docId) {
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${window.location.host}/ws/documents/${docId}`;
}

const NO_STATE = Object.freeze({});
const noopSubscribe = () => () => {};

/**
 * Runs the sync engine for one document while the page is open.
 *
 * phase: 'starting' | 'locked' (open in another tab) | 'moved' (another tab took over) | 'ready'
 *
 * `onRecovery` receives { stored, uploaded } when a merge removed unsent offline text; the
 * pre-merge copy is first kept on this device, then uploaded as a "recovered" version.
 */
export function useDocSession(docId, { workspaceId, title, onRecovery, onRestored } = {}) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const local = useLocalData();
  const [handle, setHandle] = useState({ phase: 'starting', session: null });
  const [takeover, setTakeover] = useState(0);
  const emitRecovery = useEffectEvent((outcome) => onRecovery?.(outcome));
  const emitRestored = useEffectEvent((notice) => onRestored?.(notice));
  const { store, ready: storeReady, refresh } = local;

  useEffect(() => {
    if (!docId || !userId || !storeReady) return undefined;
    let cancelled = false;
    let session = null;
    let lock = null;

    const key = `syncspace:${userId}:${docId}`;
    const starting = (async () => {
      await claimDocument(key);
      if (cancelled) return;
      lock = await acquireDocLock(key, { steal: takeover > 0 });
      if (cancelled) {
        lock?.release();
        return;
      }
      if (!lock) {
        setHandle({ phase: 'locked', session: null });
        return;
      }
      lock.stolen.then(() => {
        if (cancelled) return;
        cancelled = true;
        void session?.destroy();
        setHandle({ phase: 'moved', session: null });
      });

      session = new DocSyncSession({
        docId,
        url: socketUrl(docId),
        createSocket: (url) => new WebSocket(url),
        storage: store ? store.forSession() : null,
        network,
      });
      session.on('recovery', async ({ state }) => emitRecovery(await keepRecovery(store, docId, state)));
      session.on('restored', (notice) => emitRestored(notice));
      await session.start();
      if (cancelled) {
        await session.destroy();
        lock.release();
        return;
      }
      setHandle({ phase: 'ready', session });
    })();

    return () => {
      cancelled = true;
      setHandle({ phase: 'starting', session: null });
      // The next session for this document waits until this one has started (if it was still
      // starting) and flushed its last writes (see handoff.js). destroy() and release() are idempotent.
      trackTeardown(
        key,
        (async () => {
          await starting.catch(() => {});
          await session?.destroy();
          lock?.release();
          void refresh();
        })(),
      );
    };
  }, [docId, userId, store, storeReady, takeover, refresh]);

  // Remember what this copy is, so the offline document list can show it.
  useEffect(() => {
    if (store && workspaceId) void store.setDocInfo(docId, { workspaceId, title }).catch(() => {});
  }, [store, docId, workspaceId, title]);

  const session = handle.session;
  const subscribe = useCallback((listener) => (session ? session.on('change', listener) : () => {}), [session]);
  const state = useSyncExternalStore(session ? subscribe : noopSubscribe, () => (session ? session.state : NO_STATE));

  // A copy from before a merge that couldn't be sent at the time is sent on the next connection.
  const connected = state.connection === 'connected';
  useEffect(() => {
    if (store && connected) sendRecoveries(store, docId).catch(() => {});
  }, [store, docId, connected]);

  // Keep the per-document pending counts in the document list current.
  const pending = session ? Math.max(0, (state.localVersion ?? 0) - (state.durableVersion ?? 0)) : 0;
  const hadPending = useRef(false);
  useEffect(() => {
    const has = pending > 0;
    if (has !== hadPending.current) {
      hadPending.current = has;
      void refresh();
    }
  }, [pending, refresh]);

  const takeOver = useCallback(() => setTakeover((value) => value + 1), []);

  return { phase: handle.phase, session, state, hasStorage: Boolean(store), takeOver };
}
