// Translates sync-engine state into what the interface says. Every sentence here must be
// literally true of the engine state it is derived from; see docs/design.md, "Say exactly what
// is true".

const counted = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

// Why edits cannot be sent once the server has closed the door, and what is so with none waiting.
const BLOCKED = {
  4401: {
    label: 'Signed out',
    waiting: () => 'Sign in again to send them.',
    nothing: { title: 'You’re signed out', detail: 'The server has everything written here. Sign in again to keep syncing.' },
  },
  4403: {
    label: 'Access removed',
    waiting: () => 'You’re no longer in this workspace, so they can’t be sent.',
    nothing: { title: 'You no longer have access', detail: 'This copy stays as it is. New edits don’t reach it.' },
  },
  4404: {
    label: 'Not available',
    waiting: () => 'This document no longer exists, or you lost access to it.',
    nothing: { title: 'This document isn’t available', detail: 'It may have been deleted, or you may have lost access to it.' },
  },
  4410: {
    label: 'Document closed',
    waiting: () => 'The document was moved to the trash or deleted.',
    nothing: { title: 'This document is closed', detail: 'It was moved to the trash or deleted.' },
  },
};
const DISCONNECTED = {
  label: 'Disconnected',
  waiting: () => 'The server closed the connection.',
  nothing: { title: 'The server closed the connection', detail: 'The server has everything written here.' },
};

/** What is said while edits are on their way over a working connection. No count: it would tick with every letter. */
export const SENDING = Object.freeze({
  mark: 'sending',
  headline: 'Sending…',
  server: Object.freeze({ tone: 'busy', label: 'Storing your edits…' }),
  verdict: Object.freeze({ title: 'Sending your edits…', detail: 'Each one is stored as it arrives.' }),
});

export const SAVING = Object.freeze({ tone: 'busy', label: 'Saving…', detail: null });

/** Whether the document's text has been here since the page opened, so there is something to show. */
export function hasOpened(state) {
  return Boolean(state.hasLocalCopy || state.serverSynced || state.lastServerContactAt);
}

/**
 * @param {object} state  DocSyncSession state
 * @param {object} context { hasStorage, now }
 * @returns `headline` and `mark` for the bar; `verdict` ({ title, detail }), which answers "is my
 *   writing safe, and does everyone have it?"; and where each copy stands (`device`, `server`).
 */
export function describeSync(state, { hasStorage = true, now = Date.now() } = {}) {
  const pending = Math.max(0, state.localVersion - state.durableVersion);
  const connected = state.connection === 'connected';
  const readOnly = state.role === 'viewer';
  const opened = hasOpened(state);
  const blocked = state.blocked ? (BLOCKED[state.blocked.code] ?? DISCONNECTED) : null;
  const sending = connected && pending > 0 && !state.readOnlyRejected && !blocked;

  // ---- This device ----------------------------------------------------------------------
  let device;
  if (!hasStorage) {
    device = {
      tone: 'none',
      label: 'Not kept here',
      detail: 'This browser doesn’t let SyncSpace save documents. Edits live only in this tab until the server has them.',
    };
  } else if (state.localError) {
    device = {
      tone: 'error',
      label: 'Couldn’t save',
      detail: state.localError.code === 'quota' ? state.localError.message : 'The browser couldn’t write to its storage.',
    };
  } else if (state.localWritesPending > 0) {
    device = SAVING;
  } else if (state.hasLocalCopy) {
    device = { tone: 'ok', label: 'Saved. Opens offline too', detail: null };
  } else {
    const coming = !blocked && state.connection !== 'offline';
    device = { tone: coming ? 'busy' : 'none', label: coming ? 'No copy here yet' : 'No copy here', detail: null };
  }

  // ---- Server ----------------------------------------------------------------------------
  let server;
  if (blocked) {
    server = { tone: 'error', label: blocked.label };
  } else if (state.readOnlyRejected) {
    server = { tone: 'error', label: 'Doesn’t accept your edits' };
  } else if (sending) {
    server = SENDING.server;
  } else if (connected) {
    server = { tone: 'ok', label: readOnly ? 'Up to date' : 'Has all your edits' };
  } else if (state.connection === 'offline') {
    server = { tone: 'away', label: 'Not reachable: you’re offline' };
  } else if (state.connection === 'waiting') {
    const seconds = state.retryAt ? Math.max(1, Math.ceil((state.retryAt - now) / 1000)) : null;
    server = { tone: 'away', label: seconds ? `Not reachable: retrying in ${seconds}s` : 'Not reachable: retrying' };
  } else {
    server = { tone: 'busy', label: 'Connecting…' };
  }

  // ---- Summary ---------------------------------------------------------------------------
  const failing = device.tone === 'error';
  const fault = Boolean(blocked) || state.readOnlyRejected || failing;
  let mark;
  if (fault) mark = 'fault';
  else if (connected) mark = sending ? SENDING.mark : 'register';
  else mark = pending > 0 ? 'held' : 'idle';

  let headline;
  if (blocked) headline = blocked.label;
  else if (state.readOnlyRejected) headline = 'Edits not accepted';
  else if (failing) headline = 'Couldn’t save on this device';
  else if (!opened && state.connection === 'offline') headline = 'Not on this device';
  else if (!opened && state.connection !== 'waiting') headline = 'Loading…';
  else if (sending) headline = SENDING.headline;
  else if (connected) headline = readOnly ? 'Up to date' : 'Stored on server';
  else if (pending > 0) headline = hasStorage ? 'Saved on this device only' : 'Not saved anywhere yet';
  else if (state.connection === 'offline') headline = 'Offline';
  else headline = state.lastServerContactAt || state.connection === 'waiting' ? 'Reconnecting…' : 'Connecting…';

  const verdict = sending && !failing ? SENDING.verdict : judge();

  // Unsent changes with nowhere to keep them are at risk; everything else is held somewhere.
  const safe = pending === 0 || (hasStorage && !failing);

  return { device, server, mark, headline, verdict, pending, connected, fault, safe };

  function judge() {
    if (!opened) {
      if (blocked) return blocked.nothing;
      if (state.connection === 'offline') return { title: 'No copy on this device', detail: 'You’re offline, and this document hasn’t been opened here before.' };
      if (state.connection === 'waiting') return { title: 'The server can’t be reached', detail: 'The document opens by itself as soon as it answers.' };
      return { title: 'Getting the document…', detail: hasStorage ? 'A copy is then kept on this device.' : 'This browser won’t keep a copy.' };
    }

    if (pending > 0) {
      const one = pending === 1;
      const why = blocked
        ? blocked.waiting()
        : state.readOnlyRejected
          ? 'You’re now a viewer, so the server doesn’t accept them.'
          : state.connection === 'offline'
            ? `${one ? 'It goes' : 'They go'} to the server when you’re back online.`
            : `${one ? 'It goes' : 'They go'} to the server as soon as it answers.`;
      if (failing) return { title: 'This device couldn’t save the latest edits', detail: sending ? 'They’re on their way to the server. Keep this tab open until it has them.' : `Keep this tab open: they may be nowhere else. ${why}` };
      const title = `${counted(pending, 'edit is', 'edits are')} only ${hasStorage ? 'on this device' : 'in this tab'}`;
      return { title, detail: hasStorage ? why : `Keep this tab open. ${why}` };
    }

    if (blocked) return blocked.nothing;
    if (failing) return { title: 'This device couldn’t save the latest edits', detail: 'The server has yours. The copy here may be out of date when you’re offline.' };
    if (connected) {
      return readOnly
        ? { title: 'You have the latest text', detail: 'Changes appear here as people make them.' }
        : { title: 'Everything here is stored', detail: 'Anyone who opens this document sees it.' };
    }
    const waitingForNothing = readOnly
      ? { title: 'This is the text as you last had it', detail: 'Later changes appear when the connection is back.' }
      : { title: 'Nothing is waiting to be sent', detail: hasStorage ? 'Edits are kept here, and sent when the connection is back.' : 'Until the connection is back, edits stay only in this tab.' };
    if (state.connection === 'offline' || state.connection === 'waiting' || state.lastServerContactAt) return waitingForNothing;
    return { title: 'Checking with the server…', detail: 'This is the copy saved on this device.' };
  }
}

/** A short sentence for screen readers when the summary changes meaningfully. */
export function transitionMessage(previous, next) {
  if (!previous || previous.headline === next.headline) return null;
  if (next.mark === 'fault') return `${next.verdict.title}. ${next.verdict.detail}`;
  const wasAway = previous.mark === 'held' || previous.mark === 'idle';
  if (next.headline === 'Not saved anywhere yet') return `${next.verdict.title}. ${next.verdict.detail}`;
  if (!wasAway && (next.headline === 'Offline' || next.headline === 'Saved on this device only')) {
    if (next.device.tone === 'none') return 'Offline. This browser can’t save your edits, so keep this tab open.';
    return 'Offline. Your edits are saved on this device and are sent when the connection is back.';
  }
  // Opening a document is not coming back to it.
  if (previous.headline === 'Loading…' || previous.headline === 'Connecting…') return null;
  if ((wasAway || previous.mark === 'fault') && next.mark === 'sending') return 'Back online. Sending your edits.';
  if ((wasAway || previous.mark === 'fault') && next.mark === 'register') return 'Back online. Everything on this device is stored on the server.';
  return null;
}
