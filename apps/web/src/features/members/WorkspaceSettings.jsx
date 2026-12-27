import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Settings } from 'lucide-react';
import { LIMITS } from '@syncspace/shared/limits';
import { api, fieldError } from '../../lib/api.js';
import { invalidate } from '../../lib/resource.js';
import { useAnnounce } from '../../ui/Announcer.jsx';
import { Button } from '../../ui/Button.jsx';
import { Dialog } from '../../ui/Dialog.jsx';
import { TextField } from '../../ui/TextField.jsx';
import { errorText } from './errors.js';

function RenameForm({ workspace, onDone }) {
  const announce = useAnnounce();
  const [name, setName] = useState(workspace.name);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function rename(event) {
    event.preventDefault();
    if (busy) return;
    if (name.trim() === workspace.name) {
      onDone();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.patch(`/workspaces/${workspace.id}`, { name });
      invalidate('workspace');
      announce(`This workspace is now called ${name.trim()}.`);
      onDone();
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={rename} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <TextField
        autoFocus
        label="Workspace name"
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={error && (fieldError(error, 'name') ?? errorText(error, 'The workspace could not be renamed.'))}
        className="min-w-0 flex-1"
        maxLength={LIMITS.workspaceNameMax}
        autoComplete="off"
      />
      <Button type="submit" aria-disabled={busy || undefined} className="sm:mt-[1.875rem]">
        Rename
      </Button>
    </form>
  );
}

function DeleteForm({ workspace, onClose }) {
  const navigate = useNavigate();
  const announce = useAnnounce();
  const [confirmName, setConfirmName] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function remove(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.delete(`/workspaces/${workspace.id}`, { confirmName });
      invalidate('workspaces');
      announce(`${workspace.name} was deleted.`);
      navigate('/w', { replace: true });
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={remove} noValidate className="flex flex-col gap-5">
      <p>Every document in it and all of their history are deleted for everyone, and nobody can get them back.</p>
      <TextField
        label={`Type “${workspace.name}” to confirm`}
        value={confirmName}
        onChange={(event) => setConfirmName(event.target.value)}
        error={error && errorText(error, 'The workspace could not be deleted.')}
        autoComplete="off"
        spellCheck={false}
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button autoFocus variant="quiet" onClick={onClose}>
          Keep it
        </Button>
        <Button type="submit" variant="danger" aria-disabled={busy || undefined} disabled={confirmName.trim() !== workspace.name}>
          Delete workspace
        </Button>
      </div>
    </form>
  );
}

/** Renaming and deleting, behind a button: rarely needed, and never in the way of the people. */
export function WorkspaceSettings({ workspace }) {
  const [open, setOpen] = useState(null); // 'settings', then perhaps 'delete'
  const close = () => setOpen(null);
  return (
    <>
      <Button size="sm" className="flex-none" onClick={() => setOpen('settings')}>
        <Settings aria-hidden="true" size={16} /> Settings
      </Button>
      {/* One dialog for both, so the shade behind it stays while its contents change. */}
      <Dialog open={open !== null} onClose={close} title={open === 'delete' ? `Delete ${workspace.name}?` : 'Workspace settings'} size="md">
        {open === 'delete' ? (
          <DeleteForm workspace={workspace} onClose={close} />
        ) : (
          <>
            <RenameForm workspace={workspace} onDone={close} />
            <div className="flex flex-col items-start gap-3 border-t border-rule pt-5">
              <p>Deleting the workspace removes it, and every document in it, for everyone.</p>
              <Button variant="danger-outline" onClick={() => setOpen('delete')}>
                Delete workspace…
              </Button>
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}
