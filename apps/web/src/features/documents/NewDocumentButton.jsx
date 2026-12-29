import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import { can } from '@syncspace/shared/roles';
import { api, NetworkError } from '../../lib/api.js';
import { getEntry, invalidate, setData } from '../../lib/resource.js';
import { useOnline } from '../../lib/online.js';
import { useAnnounce } from '../../ui/Announcer.jsx';
import { Button } from '../../ui/Button.jsx';

const NEEDS_CONNECTION = 'New documents need a connection. Try again when you’re online.';

/** The server records a title and the first words a moment after they are typed; by then it has. */
const RECORDED_MS = 2_500;

/**
 * Puts a new document in the list where the server lists it. The list in hand knows the titles just
 * typed here and the server may not yet, so it is asked for the whole list only a little later.
 */
function addToList(workspaceId, document) {
  const key = `docs:${workspaceId}`;
  if (!getEntry(key).data) return invalidate(key);
  setData(key, (list) => {
    const others = list.filter((item) => item.id !== document.id);
    return [...others.filter((item) => item.pinned), document, ...others.filter((item) => !item.pinned)];
  });
  setTimeout(() => invalidate(key), RECORDED_MS);
  return undefined;
}

/** Creates a document and opens it. Creation needs the server (it assigns the id and checks access). */
export function NewDocumentButton({ workspaceId, role, size = 'md', variant = 'outline', label = 'New document' }) {
  const navigate = useNavigate();
  const online = useOnline();
  const announce = useAnnounce();
  const [busy, setBusy] = useState(false);
  if (!role || !can(role, 'doc.create')) return null;

  async function create() {
    if (!online) {
      announce(NEEDS_CONNECTION, { urgent: true });
      return;
    }
    setBusy(true);
    try {
      const { document } = await api.post(`/workspaces/${workspaceId}/documents`, { title: '' });
      addToList(workspaceId, document);
      invalidate('workspace'); // the document counts
      navigate(`/w/${workspaceId}/d/${document.id}`, { state: { focusTitle: true } });
    } catch (error) {
      announce(error instanceof NetworkError ? NEEDS_CONNECTION : error.message, { urgent: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      // Without a connection it can still be reached and pressed, and then says why it can't.
      variant={online ? variant : 'unavailable'}
      size={size}
      onClick={create}
      busy={busy}
      aria-label={size === 'sm' ? 'New document' : undefined}
      aria-description={online ? undefined : 'Needs a connection'}
      title={online ? undefined : 'Needs a connection'}
    >
      {!busy && <Plus aria-hidden="true" size={18} />}
      {size === 'sm' ? 'New' : label}
    </Button>
  );
}
