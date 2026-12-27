// What the sign-in pages know, apart from how they look: how far the form has come, where this
// device's copy lies on the lit table, the words for each state, and what to say when an attempt
// fails. Pure and tested; the drawing is in LitTable.jsx, the form in AuthPages.jsx.
import { LIMITS } from '@syncspace/shared/limits';
import { ApiError, NetworkError } from '../../lib/api.js';

/** How long to wait for an answer before saying there is none. A late answer still counts. */
export const ANSWER_MS = 10_000;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const looksLikeEmail = (value) => EMAIL.test(value.trim());

/**
 * How complete the form is, 0 to 1, in one step per field: the copy and the light move when a
 * field is done, not for every letter.
 */
export function formProgress(mode, { name = '', email = '', password = '' }) {
  const done = mode === 'register'
    ? [name.trim(), looksLikeEmail(email), password.length >= LIMITS.passwordMin]
    : [looksLikeEmail(email), password];
  return done.filter(Boolean).length / done.length;
}

/** Where this device's copy rests when nobody is signed in: % of its own size, and degrees, off the server's. */
export const OUT = Object.freeze({ xPercent: -5.3, yPercent: 4.8, rotation: -4.5 });

/**
 * Where this device's copy lies. It comes at most half way in while the form is filled, further
 * while the request is out, and into line only when the server has said yes.
 * @param {{ phase: 'idle' | 'busy' | 'success' | 'error', progress: number }} state
 */
export function restingPose({ phase, progress }) {
  const away = phase === 'success' ? 0 : phase === 'busy' ? 0.22 : 1 - 0.5 * progress;
  return { xPercent: OUT.xPercent * away, yPercent: OUT.yPercent * away, rotation: OUT.rotation * away };
}

/** The table's state in words, shown beside the registration mark. */
export function describeTable({ mode, phase, title }) {
  // An invitation that can't be used says so itself; the table then has no title and nothing to add.
  if (mode === 'invite') return phase === 'busy' ? 'Joining…' : phase === 'success' ? 'You’ve joined' : title ? 'You haven’t joined yet' : null;
  if (phase === 'busy') return mode === 'register' ? 'Creating your account…' : 'Signing in…';
  if (phase === 'success') return 'In step with the server';
  return mode === 'register' ? 'No account on this device yet' : 'Not signed in on this device';
}

/** What can be seen to be wrong before asking the server, in the server's own words. */
export function checkForm(mode, { name, email, password }) {
  const fields = {};
  if (mode === 'register' && !name.trim()) fields.name = 'Enter your name.';
  if (!looksLikeEmail(email)) fields.email = 'Enter a valid email address.';
  if (mode === 'register' && password.length < LIMITS.passwordMin) fields.password = `Use at least ${LIMITS.passwordMin} characters.`;
  if (mode === 'signin' && !password) fields.password = 'Enter your password.';
  return Object.keys(fields).length ? fields : null;
}

/** After this failure, an account may or may not have been created. */
export const leavesDoubt = (error) => !(error instanceof ApiError) || error.status >= 500;

const RETRY = 'Try again with the same details: if it was, you’ll be signed in.';

/** @returns {{ fields?: Record<string, string>, message?: string, taken?: boolean }} */
export function describeFailure(mode, error) {
  if (error instanceof ApiError && error.code === 'validation_failed') {
    const fields = Object.fromEntries(Object.entries(error.details?.fieldErrors ?? {}).map(([field, messages]) => [field, messages[0]]));
    return Object.keys(fields).length ? { fields } : { message: error.message };
  }
  if (error instanceof ApiError && error.code === 'email_taken') return { message: 'An account with this email already exists.', taken: true };
  if (mode === 'register' && leavesDoubt(error)) {
    const cause = error instanceof ApiError ? 'Something went wrong on the server' : 'The connection to SyncSpace failed';
    return { message: `${cause}, so we don’t know whether your account was created. ${RETRY}` };
  }
  if (error instanceof ApiError && error.status < 500) return { message: error.message };
  if (error instanceof NetworkError) return { message: 'SyncSpace could not be reached. Check your connection and try again.' };
  return { message: 'Something went wrong on the server. Try again.' };
}

/** When ANSWER_MS has passed. The request is still out, and its answer is still welcome. */
export const describeSilence = (mode) =>
  mode === 'register'
    ? `SyncSpace hasn’t answered, so we don’t know yet whether your account was created. ${RETRY}`
    : 'SyncSpace hasn’t answered yet. If it still does, you’ll be signed in. You can also try again now.';

/** Only a path on this site: never another site's address, however it is written. */
export function safeNext(value) {
  if (!value?.startsWith('/')) return '/';
  try {
    const url = new URL(value, 'https://syncspace.invalid');
    return url.origin === 'https://syncspace.invalid' ? `${url.pathname}${url.search}${url.hash}` : '/';
  } catch {
    return '/';
  }
}

/** A small store shared by the page (which acts) and the table (which shows it). */
export function createAuthStage(initial = {}) {
  let state = { mode: 'signin', phase: 'idle', progress: 0, jolts: 0, name: '', title: null, from: null, ...initial };
  const listeners = new Set();
  return {
    get: () => state,
    set(partial) {
      const next = { ...state, ...partial };
      if (Object.keys(next).every((key) => next[key] === state[key])) return;
      state = next;
      listeners.forEach((listener) => listener());
    },
    /** A failed attempt: the copy slips back out. */
    jolt() {
      this.set({ phase: 'error', jolts: state.jolts + 1 });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
