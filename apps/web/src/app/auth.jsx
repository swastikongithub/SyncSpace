import { createContext, useCallback, useContext, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { api, NetworkError, onUnauthorized } from '../lib/api.js';
import { deviceMemory } from '../lib/device-memory.js';
import { clearAll, refreshAll } from '../lib/resource.js';

const AuthContext = createContext(null);

/**
 * Session states:
 *  checking    first verification in progress
 *  signed-in   the server confirmed the session
 *  offline     the server is unreachable; working as the last user who signed in on this device
 *  expired     the server rejected a previously valid session mid-use (sign in again to resume syncing)
 *  signed-out  no session
 */
export function AuthProvider({ children }) {
  const [state, setState] = useState(() => {
    const serverSignOutPending = deviceMemory.pendingSignOut();
    return { status: 'checking', user: serverSignOutPending ? null : deviceMemory.lastUser(), serverSignOutPending };
  });
  const checking = useRef(null);
  const userId = state.user?.id;
  const signIns = useRef(0);

  const verify = useCallback(() => {
    checking.current ??= (async () => {
      const signingOut = deviceMemory.pendingSignOut();
      let signedOut = false;
      // An answer that comes after someone has signed in is about the session before theirs.
      const before = signIns.current;
      const settle = (next) => before === signIns.current && setState(next);
      try {
        if (signingOut) {
          // A sign-out made while offline: end the server session now that we can.
          await api.post('/auth/logout');
          deviceMemory.setPendingSignOut(false);
          signedOut = true;
        }
        const { user } = await api.get('/auth/session');
        if (before === signIns.current) deviceMemory.setLastUser(user);
        settle({ status: 'signed-in', user });
      } catch (error) {
        if (error instanceof NetworkError) {
          const serverSignOutPending = deviceMemory.pendingSignOut();
          const last = serverSignOutPending ? null : deviceMemory.lastUser();
          settle(last ? { status: 'offline', user: last } : { status: 'signed-out', user: null, offline: true, serverSignOutPending });
        } else {
          // Signing out forgets the last user, so if there is one their session ended by itself
          // (the browser drops an expired cookie, and the server then sees no session at all).
          const last = deviceMemory.lastUser();
          settle({
            status: 'signed-out',
            user: null,
            endedFor: error?.status === 401 ? last : null,
            serverSignOutPending: signingOut && !signedOut,
            serverSignOutDone: signedOut,
          });
        }
      } finally {
        checking.current = null;
      }
    })();
    return checking.current;
  }, []);

  useEffect(() => {
    void verify();
  }, [verify]);

  // Coming back online is the moment to confirm an offline session is still valid.
  // It is also the moment to end one that was signed out of while offline.
  const onOnline = useEffectEvent(() => {
    if (state.status === 'offline' || (state.status === 'signed-out' && (state.offline || state.serverSignOutPending))) void verify();
  });
  useEffect(() => {
    const listener = () => onOnline();
    window.addEventListener('online', listener);
    return () => window.removeEventListener('online', listener);
  }, []);

  /** The server rejected our session (an API 401 or a WebSocket 4401): keep the user, ask to sign in. */
  const expire = useCallback(() => {
    setState((current) => (current.status === 'signed-in' ? { ...current, status: 'expired' } : current));
  }, []);

  useEffect(() => {
    onUnauthorized(expire);
  }, [expire]);

  /**
   * `beforeCommit` runs after the server accepts and before this tab switches to the user (which
   * remounts everything under LocalDataProvider): the sign-in page uses it to finish its moment.
   * `signal` gives up on the request.
   */
  const signIn = useCallback(async ({ email, password }, { beforeCommit, signal } = {}) => {
    // Ending an earlier session clears the cookie: not after this one has been set.
    if (deviceMemory.pendingSignOut()) await checking.current;
    const { user } = await api.post('/auth/login', { email, password }, { signal });
    signIns.current += 1;
    await beforeCommit?.();
    deviceMemory.setPendingSignOut(false);
    deviceMemory.setLastUser(user);
    // Signing in again after a session ended happens on top of an open page: it must not go blank.
    if (user.id === userId) refreshAll();
    else clearAll();
    setState({ status: 'signed-in', user });
    return user;
  }, [userId]);

  const register = useCallback(async ({ name, email, password }, { beforeCommit, signal } = {}) => {
    if (deviceMemory.pendingSignOut()) await checking.current;
    const { user } = await api.post('/auth/register', { name, email, password }, { signal });
    signIns.current += 1;
    await beforeCommit?.();
    deviceMemory.setPendingSignOut(false);
    deviceMemory.setLastUser(user);
    clearAll();
    setState({ status: 'signed-in', user });
    return user;
  }, []);

  /**
   * Signs out. `eraseDevice` also deletes this user's offline copies from this browser.
   * Returns { serverConfirmed, erased } so the UI can be honest when the server could not be
   * reached, or the browser would not delete the copies.
   */
  const signOut = useCallback(
    async ({ eraseDevice = false } = {}) => {
      const user = state.user;
      let serverConfirmed = true;
      try {
        await api.post('/auth/logout');
      } catch (error) {
        if (!(error instanceof NetworkError)) throw error;
        serverConfirmed = false;
        deviceMemory.setPendingSignOut(true);
      }
      // Already loaded: being signed in needs it (local-data.jsx).
      let erased = false;
      if (eraseDevice && user) {
        erased = await import('@syncspace/sync-client')
          .then(({ deleteUserStore }) => deleteUserStore(user.id))
          .then(() => true, () => false);
      }
      deviceMemory.setLastUser(null);
      clearAll();
      // When offline, the sign-in page explains that the server session ends once back online.
      setState({ status: 'signed-out', user: null, serverSignOutPending: !serverConfirmed });
      return { serverConfirmed, erased };
    },
    [state.user],
  );

  const value = useMemo(
    () => ({ ...state, verify, expire, signIn, register, signOut }),
    [state, verify, expire, signIn, register, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
