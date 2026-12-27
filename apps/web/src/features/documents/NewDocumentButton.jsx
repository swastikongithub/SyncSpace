import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import { can } from '@syncspace/shared/roles';
import { api, NetworkError } from '../../lib/api.js';
import { invalidate } from '../../lib/resource.js';
import { useOnline } from '../../lib/online.js';
import { useAnnounce } from '../../ui/Announcer.jsx';
import { Button } from '../../ui/Button.jsx';

const NEEDS_CONNECTION = 'New documents need a connection. Try again when you’re online.';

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
      invalidate(`docs:${workspaceId}`);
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
