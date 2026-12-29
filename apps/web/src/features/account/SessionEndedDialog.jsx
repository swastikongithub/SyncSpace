import { useRef, useState } from 'react';
import { useAuth } from '../../app/auth.jsx';
import { useLocalData } from '../../app/local-data.jsx';
import { ApiError, fieldError } from '../../lib/api.js';
import { Button } from '../../ui/Button.jsx';
import { Dialog } from '../../ui/Dialog.jsx';
import { RegistrationMark } from '../../ui/RegistrationMark.jsx';
import { SteadyLabel } from '../../ui/SteadyLabel.jsx';
import { TextField } from '../../ui/TextField.jsx';

function ReauthenticateForm({ email, onDismiss }) {
  const auth = useAuth();
  const field = useRef(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await auth.signIn({ email, password }, { signal: AbortSignal.timeout(10_000) });
    } catch (failure) {
      if (!(failure instanceof ApiError)) setError('SyncSpace could not be reached. Check your connection and try again.');
      else if (failure.code === 'invalid_credentials') setError('That password doesn’t match this account.');
      else setError(fieldError(failure, 'password') ?? failure.message);
      setBusy(false);
      field.current?.select();
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <p className="[overflow-wrap:anywhere]">
        Sign in again as <strong>{email}</strong>
      </p>
      {/* Tells a password manager whose password this is. */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <TextField
        ref={field}
        label="Password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={error}
        autoFocus
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="quiet" onClick={onDismiss}>
          Keep working
        </Button>
        <Button type="submit" variant="primary" aria-disabled={busy || undefined}>
          <SteadyLabel
            show={busy ? 'busy' : 'signIn'}
            labels={{
              signIn: 'Sign in',
              busy: (
                <>
                  <RegistrationMark state="sending" size={18} tone="current" /> Signing in…
                </>
              ),
            }}
          />
        </Button>
      </div>
    </form>
  );
}

function ExpiredSession({ email }) {
  const { error: storeError } = useLocalData();
  const [dismissed, setDismissed] = useState(false);
  return (
    <>
      <Dialog
        open={!dismissed}
        onClose={() => setDismissed(true)}
        title="Your session ended"
        description={
          storeError
            ? 'This browser can’t keep your edits, so sign in again before you close this tab, or anything not yet sent is lost.'
            : 'Nothing is lost. Until you sign in again, what you write is saved on this device only, and nobody else sees it.'
        }
        size="sm"
      >
        <ReauthenticateForm email={email} onDismiss={() => setDismissed(true)} />
      </Dialog>
      {dismissed && (
        <div role="status" className="flex items-center gap-3 rounded-lg bg-sheet py-1.5 pl-4 pr-1.5 text-ink shadow-lifted">
          <RegistrationMark state="held" />
          <p className="flex-1 leading-snug">Signed out: nothing is being sent.</p>
          <Button size="sm" onClick={() => setDismissed(false)}>
            Sign in
          </Button>
        </div>
      )}
    </>
  );
}

/** Shown when the server rejects a session mid-use. Editing continues on this device meanwhile. */
export function SessionEndedDialog() {
  const auth = useAuth();
  if (auth.status !== 'expired' || !auth.user) return null;
  return <ExpiredSession email={auth.user.email} />;
}
