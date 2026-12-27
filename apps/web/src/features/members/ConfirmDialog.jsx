import { useState } from 'react';
import { Button } from '../../ui/Button.jsx';
import { Dialog } from '../../ui/Dialog.jsx';
import { RegistrationMark } from '../../ui/RegistrationMark.jsx';
import { SteadyLabel } from '../../ui/SteadyLabel.jsx';
import { errorText } from './errors.js';

function Question({ children, keep, act, busyLabel, onAct, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onAct();
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }

  return (
    <>
      <div className="flex flex-col gap-3">{children}</div>
      {error && (
        <p role="alert" className="font-semibold text-correction">
          {errorText(error, 'That didn’t work. Try again.')}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {/* Opens here, so Enter pressed too soon changes nothing. */}
        <Button data-autofocus variant="quiet" onClick={onClose}>
          {keep}
        </Button>
        <Button variant="danger" aria-disabled={busy || undefined} onClick={confirm}>
          <SteadyLabel
            show={busy ? 'busy' : 'act'}
            labels={{
              act,
              busy: (
                <>
                  <RegistrationMark state="sending" size={18} tone="current" />
                  {busyLabel}
                </>
              ),
            }}
          />
        </Button>
      </div>
    </>
  );
}

/**
 * Asks before something that can't be taken back with one press. `onAct` does it and closes the
 * dialog; if it throws, the dialog stays and says why.
 */
export function ConfirmDialog({ open, onClose, title, ...question }) {
  return (
    <Dialog open={open} onClose={onClose} title={title} size="md">
      <Question onClose={onClose} {...question} />
    </Dialog>
  );
}
