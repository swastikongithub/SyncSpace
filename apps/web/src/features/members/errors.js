import { ApiError, NetworkError } from '../../lib/api.js';

/** Why something about the people here could not be done, and what to do about it. */
export function errorText(error, fallback) {
  if (error instanceof NetworkError) {
    return navigator.onLine === false
      ? 'You’re offline, and this needs a connection. Try again when you’re back online.'
      : 'SyncSpace couldn’t be reached. Try again in a moment.';
  }
  return error instanceof ApiError ? error.message : fallback;
}
