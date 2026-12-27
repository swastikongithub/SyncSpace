import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '../../app/auth.jsx';
import { useLocalData } from '../../app/local-data.jsx';
import { useOnline } from '../../lib/online.js';
import { useAnnounce } from '../../ui/Announcer.jsx';
import { Button } from '../../ui/Button.jsx';
import { Dialog } from '../../ui/Dialog.jsx';
import { RegistrationMark } from '../../ui/RegistrationMark.jsx';
import { SteadyLabel } from '../../ui/SteadyLabel.jsx';

const LISTED = 4;

/** Where everything written on this device is now: one sentence, or the list of what is unsent. */
function WhereItIs({ pendingDocs, online, unreadable }) {
  const rest = pendingDocs.length - LISTED;
  if (unreadable) {
    return (
      <p>
        This browser isn’t keeping copies of your documents, so SyncSpace can’t check here that all your edits were sent. In an open document,
        wait for “Stored on server” before you sign out.
      </p>
    );
  }
  const stored = pendingDocs.length === 0;
  return (
    // One mark for both, so this device's copy is seen sliding into line when the last edit is stored.
    <div className="flex items-start gap-2.5">
      <RegistrationMark state={stored ? 'register' : online ? 'sending' : 'held'} className="mt-0.5" />
      {stored ? (
        <p>Everything you wrote on this device is stored on the server.</p>
      ) : (
        <div className="min-w-0">
          <p className="font-bold">Some changes haven’t reached the server</p>
          <ul className="mt-1 [overflow-wrap:anywhere]">
            {pendingDocs.slice(0, LISTED).map((meta) => (
              <li key={meta.docId}>
                {meta.title || 'Untitled'}: {meta.pending} {meta.pending === 1 ? 'edit' : 'edits'}
              </li>
            ))}
            {rest > 0 && <li>and {rest === 1 ? 'one more document' : `${rest} more documents`}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

function Choice({ checked, onChoose, title, children, ...props }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-3">
      <input type="radio" name="device-copies" className="mt-1 size-4 flex-none" checked={checked} onChange={onChoose} {...props} />
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-graphite">{children}</span>
      </span>
    </label>
  );
}

/**
 * Sign-out on a device that may hold unsent work. The choices are explicit:
 * keep this device's copies (they sync on the next sign-in here), or erase them.
 * Mounted only while open, so every opening starts from the safe default.
 */
function SignOutFlow({ onClose }) {
  const auth = useAuth();
  const { store, error: storeError, pendingDocs, refresh } = useLocalData();
  const navigate = useNavigate();
  const announce = useAnnounce();
  const online = useOnline() && auth.status !== 'offline';
  const [checked, setChecked] = useState(false); // what is unsent has been counted since this opened
  const [erase, setErase] = useState(false);
  const [confirmLoss, setConfirmLoss] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);

  const hasPending = pendingDocs.length > 0;
  const unreadable = !store && Boolean(storeError);
  const blocked = erase && hasPending && !confirmLoss;

  // Counted now, and again while edits are still on their way, so the list is never out of date.
  useEffect(() => {
    if (!store) return undefined;
    let open = true;
    void refresh().then(() => open && setChecked(true));
    const timer = hasPending ? setInterval(refresh, 1000) : undefined;
    return () => {
      open = false;
      clearInterval(timer);
    };
  }, [store, refresh, hasPending]);

  async function signOut() {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const { erased } = await auth.signOut({ eraseDevice: erase });
      if (erase && !erased) {
        announce('You’re signed out, but this browser didn’t erase your documents. Clear this site’s data in the browser’s settings.', { urgent: true });
      }
      navigate('/signin', { replace: true });
    } catch (error) {
      setFailure(error.message);
      setBusy(false);
    }
  }

  return (
    <Dialog open onClose={onClose} title="Sign out" size="md">
      <div className={`flex flex-col gap-2 ${checked || unreadable ? '' : 'invisible'}`}>
        <WhereItIs pendingDocs={pendingDocs} online={online} unreadable={unreadable} />
        {!online && <p>You’re offline. You can sign out here now, but signing in again needs a connection.</p>}
      </div>

      <fieldset className="flex flex-col divide-y divide-rule border-y border-rule">
        <legend className="sr-only">Your documents on this device</legend>
        <Choice data-autofocus title="Keep my documents on this device" checked={!erase} onChoose={() => setErase(false)}>
          {hasPending
            ? 'They open again when you next sign in here, and the unsent edits are sent then.'
            : 'They open again when you next sign in here. Other people who sign in here don’t see them.'}
        </Choice>
        <div>
          <Choice
            title="Erase my documents from this device"
            checked={erase}
            onChoose={() => {
              setErase(true);
              setConfirmLoss(false);
            }}
          >
            Best on a shared or public computer. What the server has stays there.
          </Choice>
          {/* Its room is kept, so choosing between the two moves nothing under the pointer. */}
          {hasPending && (
            <label className={`flex cursor-pointer items-start gap-3 pb-3 pl-7 font-semibold text-correction ${erase ? '' : 'invisible'}`}>
              <input
                type="checkbox"
                className="mt-1 size-4 flex-none accent-[var(--correction)]"
                checked={confirmLoss}
                onChange={(event) => setConfirmLoss(event.target.checked)}
              />
              Erase the unsent edits too. Nobody can get them back.
            </label>
          )}
        </div>
      </fieldset>

      {failure && (
        <p role="alert" className="font-semibold text-correction">
          You’re still signed in: {failure}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="quiet" onClick={onClose}>
          Stay signed in
        </Button>
        <Button variant={erase ? 'danger' : 'primary'} onClick={signOut} aria-disabled={busy || undefined} disabled={blocked}>
          <SteadyLabel
            show={busy ? 'busy' : erase ? 'erase' : 'keep'}
            labels={{
              keep: 'Sign out',
              erase: 'Erase and sign out',
              busy: (
                <>
                  <RegistrationMark state="sending" size={18} tone="current" /> Signing out…
                </>
              ),
            }}
          />
        </Button>
      </div>
    </Dialog>
  );
}

export function SignOutDialog({ open, onClose }) {
  return open ? <SignOutFlow onClose={onClose} /> : null;
}
