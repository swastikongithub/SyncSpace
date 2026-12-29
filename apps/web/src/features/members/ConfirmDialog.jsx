import { useId, useState } from 'react';
import { Button } from '../../ui/Button.jsx';
import { Dialog } from '../../ui/Dialog.jsx';
import { errorText } from './errors.js';

function Question({ children, keep, act, busyLabel, onAct, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const words = useId();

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
      <div id={words} className="flex flex-col gap-3">
        {children}
      </div>
      {error && (
        <p role="alert" className="font-semibold text-correction">
          {errorText(error, 'That didn’t work. Try again.')}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {/* Opens here, so Enter pressed too soon changes nothing, and what is asked is read out with it. */}
        <Button data-autofocus variant="quiet" aria-describedby={words} onClick={onClose}>
          {keep}
        </Button>
        <Button variant="danger" busy={busy} busyLabel={busyLabel} onClick={confirm}>
          {act}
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
