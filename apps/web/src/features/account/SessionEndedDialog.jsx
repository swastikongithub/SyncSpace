import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../app/auth.jsx';
import { useLocalData } from '../../app/local-data.jsx';
import { ApiError } from '../../lib/api.js';
import { Button } from '../../ui/Button.jsx';
import { Dialog } from '../../ui/Dialog.jsx';
import { Notice } from '../../ui/Notice.jsx';
import { RegistrationMark } from '../../ui/RegistrationMark.jsx';
import { SteadyLabel } from '../../ui/SteadyLabel.jsx';
import { TextField } from '../../ui/TextField.jsx';
import { ANSWER_MS, checkForm, describeFailure, leavesDoubt } from '../auth/registration.js';

function ReauthenticateForm({ email, onDismiss }) {
  const auth = useAuth();
  const field = useRef(null);
  const [password, setPassword] = useState('');
  // `password`: said beside the field, because the password is what is wrong. `message`: anything
  // else, below the buttons, so it moves nothing. `again`: the same details may work.
  const [problem, setProblem] = useState(null);
  const [busy, setBusy] = useState(false);
  const notice = useRef(null);
  // On a low window, such as a phone with its keyboard up, the dialog scrolls to what went wrong.
  useEffect(() => void notice.current?.scrollIntoView({ block: 'nearest' }), [problem]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const wrong = (words) => {
      setProblem({ password: words });
      field.current?.select();
    };
    const missing = checkForm('signin', { email, password })?.password;
    if (missing) return wrong(missing);
    if (navigator.onLine === false) return setProblem({ message: 'You’re offline, so nothing was sent. Connect, then try again.', offline: true, again: true });

    setBusy(true);
    setProblem(null);
    const signal = AbortSignal.timeout(ANSWER_MS);
    try {
      await auth.signIn({ email, password }, { signal });
    } catch (failure) {
      setBusy(false);
      const { fields, message } = describeFailure('signin', failure);
      if (failure instanceof ApiError && failure.code === 'invalid_credentials') wrong('That password doesn’t match this account.');
      else if (fields?.password) wrong(fields.password);
      else setProblem({ message: signal.aborted ? 'SyncSpace hasn’t answered. Try again, or keep working and sign in later.' : message, again: leavesDoubt(failure) });
    }
    return undefined;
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
        error={problem?.password}
        autoFocus
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="quiet" onClick={onDismiss}>
          Keep working
        </Button>
        <Button type="submit" variant="primary" aria-disabled={busy || undefined}>
          <SteadyLabel
            show={busy ? 'busy' : problem?.again ? 'again' : 'signIn'}
            labels={{
              signIn: 'Sign in',
              again: 'Try again',
              busy: (
                <>
                  <RegistrationMark state="sending" size={18} tone="current" /> Signing in…
                </>
              ),
            }}
          />
        </Button>
      </div>
      {problem?.message && (
        <div ref={notice}>
          <Notice tone={problem.offline ? 'caution' : 'error'} role="alert">
            {problem.message}
          </Notice>
        </div>
      )}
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
        placement="top"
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
