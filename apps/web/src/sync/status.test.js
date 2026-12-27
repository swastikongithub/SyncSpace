import { describe, expect, it } from 'vitest';
import { describeSync, hasOpened, transitionMessage } from './status.js';

const base = {
  connection: 'connected',
  role: 'editor',
  serverSynced: true,
  hasLocalCopy: true,
  localVersion: 10,
  savedVersion: 10,
  durableVersion: 10,
  localWritesPending: 0,
  localError: null,
  blocked: null,
  readOnlyRejected: false,
  lastServerContactAt: 1_000,
  retryAt: null,
};

// Before anything has come from this device or the server.
const unopened = { ...base, hasLocalCopy: false, serverSynced: false, lastServerContactAt: null };

describe('describeSync', () => {
  it('only claims "stored on server" when every local change is acknowledged', () => {
    expect(describeSync(base, { now: 2_000 }).headline).toBe('Stored on server');
    const sending = describeSync({ ...base, localVersion: 12 }, { now: 2_000 });
    expect(sending.headline).toBe('Sending…');
    expect(sending.server.label).toBe('Storing your edits…');
    expect(sending.verdict.title).toBe('Sending your edits…');
    expect(describeSync(base).verdict.title).toBe('Everything here is stored');
    expect(sending.mark).toBe('sending');
  });

  it('describes offline work as saved on this device only, with an exact count', () => {
    const offline = describeSync({ ...base, connection: 'offline', localVersion: 11 });
    expect(offline.headline).toBe('Saved on this device only');
    expect(offline.verdict).toEqual({ title: '1 edit is only on this device', detail: 'It goes to the server when you’re back online.' });
    expect(describeSync({ ...base, connection: 'offline', localVersion: 1214 }).verdict.title).toBe('1,204 edits are only on this device');
    expect(offline.mark).toBe('held');
    expect(offline.device.label).toBe('Saved. Opens offline too');
  });

  it('does not claim local durability while a local write is in flight or failed', () => {
    expect(describeSync({ ...base, localWritesPending: 1 }).device.label).toBe('Saving…');
    const failed = describeSync({ ...base, localError: { code: 'quota', message: 'Out of space.' } });
    expect(failed.device.tone).toBe('error');
    expect(failed.mark).toBe('fault');
    expect(failed.verdict.detail).toBe('The server has yours. The copy here may be out of date when you’re offline.');
    const both = describeSync({ ...base, connection: 'offline', localVersion: 12, localError: { code: 'quota', message: 'Out of space.' } });
    expect(both.verdict.detail).toMatch(/^Keep this tab open/);
    expect(both.safe).toBe(false);
  });

  it('is explicit when nothing is kept on this device', () => {
    const memoryOnly = describeSync({ ...base, connection: 'offline', localVersion: 13 }, { hasStorage: false });
    expect(memoryOnly.headline).toBe('Not saved anywhere yet');
    expect(memoryOnly.device.label).toBe('Not kept here');
    expect(memoryOnly.verdict).toEqual({ title: '3 edits are only in this tab', detail: 'Keep this tab open. They go to the server when you’re back online.' });
    expect(memoryOnly.safe).toBe(false);
    expect(describeSync({ ...base, connection: 'offline', localVersion: 13 }).safe).toBe(true);
    expect(describeSync(base, { hasStorage: false }).safe).toBe(true); // nothing unsent, nothing at risk
  });

  it('explains terminal disconnections', () => {
    const signedOut = describeSync({ ...base, connection: 'blocked', blocked: { code: 4401 }, localVersion: 14 });
    expect(signedOut.headline).toBe('Signed out');
    expect(signedOut.verdict).toEqual({ title: '4 edits are only on this device', detail: 'Sign in again to send them.' });
    expect(describeSync({ ...base, connection: 'blocked', blocked: { code: 4403 } }).headline).toBe('Access removed');
  });

  it('tells viewers their edits were not accepted', () => {
    const rejected = describeSync({ ...base, role: 'viewer', readOnlyRejected: true, localVersion: 11 });
    expect(rejected.headline).toBe('Edits not accepted');
    expect(rejected.verdict.detail).toContain('You’re now a viewer');
    expect(describeSync({ ...base, role: 'viewer' }).headline).toBe('Up to date');
  });

  it('shows the retry countdown while reconnecting', () => {
    const waiting = describeSync({ ...base, connection: 'waiting', retryAt: 10_000 }, { now: 6_500 });
    expect(waiting.server.label).toBe('Not reachable: retrying in 4s');
    expect(waiting.headline).toBe('Reconnecting…');
  });

  it('shows loading before a first copy exists', () => {
    expect(describeSync({ ...unopened, connection: 'handshaking' }).headline).toBe('Loading…');
  });

  it('never says a document is loading when it cannot arrive', () => {
    const offline = describeSync({ ...unopened, connection: 'offline' });
    expect(offline.headline).toBe('Not on this device');
    expect(offline.device.label).toBe('No copy here');
    expect(describeSync({ ...unopened, connection: 'blocked', blocked: { code: 4404 } }).device.label).toBe('No copy here');
  });

  it('still counts a document as open when the browser keeps nothing and the connection drops', () => {
    const state = { ...base, hasLocalCopy: false, serverSynced: false, connection: 'offline', localVersion: 11 };
    expect(hasOpened(state)).toBe(true);
    expect(describeSync(state, { hasStorage: false }).headline).toBe('Not saved anywhere yet');
  });

  it('says connecting, not reconnecting, the first time', () => {
    expect(describeSync({ ...base, connection: 'connecting', lastServerContactAt: null }).headline).toBe('Connecting…');
    expect(describeSync({ ...base, connection: 'connecting' }).headline).toBe('Reconnecting…');
  });

  it('gives every state its own answer', () => {
    const states = [
      base,
      { ...base, role: 'viewer' },
      { ...base, localVersion: 11 },
      { ...base, connection: 'offline' },
      { ...base, connection: 'offline', localVersion: 11 },
      { ...base, connection: 'waiting', localVersion: 11 },
      { ...base, connection: 'blocked', blocked: { code: 4401 } },
      { ...base, connection: 'blocked', blocked: { code: 4401 }, localVersion: 11 },
      { ...base, connection: 'blocked', blocked: { code: 4403 } },
      { ...base, connection: 'blocked', blocked: { code: 4404 } },
      { ...base, connection: 'blocked', blocked: { code: 4410 } },
      { ...base, role: 'viewer', readOnlyRejected: true, localVersion: 11 },
      { ...base, localError: { code: 'quota', message: 'Out of space.' } },
      { ...unopened, connection: 'offline' },
      { ...unopened, connection: 'waiting' },
      { ...unopened, connection: 'handshaking' },
    ];
    const answers = states.map((state) => Object.values(describeSync(state).verdict).join(' '));
    expect(new Set(answers).size).toBe(states.length);
  });
});

describe('transitionMessage', () => {
  it('announces going offline and coming back, and stays quiet otherwise', () => {
    const online = describeSync(base);
    const offline = describeSync({ ...base, connection: 'offline', localVersion: 11 });
    const back = describeSync({ ...base, localVersion: 11, durableVersion: 11 });
    expect(transitionMessage(online, offline)).toMatch(/^Offline\./);
    expect(transitionMessage(offline, back)).toMatch(/^Back online\./);
    expect(transitionMessage(online, online)).toBeNull();
  });

  it('does not promise a copy where the browser keeps none', () => {
    const none = { hasStorage: false };
    const message = transitionMessage(describeSync(base, none), describeSync({ ...base, connection: 'offline' }, none));
    expect(message).toBe('Offline. This browser can’t save your edits, so keep this tab open.');
  });

  it('says it once: not again at the first letter typed offline, and not when a document merely opens', () => {
    const offline = describeSync({ ...base, connection: 'offline' });
    const typed = describeSync({ ...base, connection: 'offline', localVersion: 11 });
    expect(transitionMessage(offline, typed)).toBeNull();
    const opening = describeSync({ ...base, connection: 'connecting', lastServerContactAt: null });
    expect(transitionMessage(opening, describeSync(base))).toBeNull();
    expect(transitionMessage(typed, describeSync({ ...base, localVersion: 11 }))).toBe('Back online. Sending your edits.');
  });
});
