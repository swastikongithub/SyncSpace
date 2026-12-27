import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../../app/auth.jsx';
import { DeskMessage } from '../../app/RootLayout.jsx';
import { api, fieldError, NetworkError } from '../../lib/api.js';
import { deviceMemory } from '../../lib/device-memory.js';
import { invalidate } from '../../lib/resource.js';
import { shortDateTime } from '../../lib/time.js';
import { Brand } from '../../ui/Brand.jsx';
import { ThemeMenu } from '../../ui/ThemeMenu.jsx';
import { Button, ButtonLink } from '../../ui/Button.jsx';
import { TextField } from '../../ui/TextField.jsx';
import { useRetryOnline, useWorkspaces } from '../data.js';
import { AccountMenu } from '../shell/AppHeader.jsx';
import { COVERING_LINK, Sheet, SheetStack } from './SheetStack.jsx';

function CreateWorkspaceForm({ autoFocus }) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { workspace } = await api.post('/workspaces', { name });
      invalidate('workspaces');
      navigate(`/w/${workspace.id}`);
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <TextField
        label="Workspace name"
        hint="For example, the course, team or project it’s for."
        value={name}
        onChange={(event) => setName(event.target.value)}
        error={fieldError(error, 'name')}
        autoFocus={autoFocus}
        maxLength={80}
        required
      />
      {error && !fieldError(error, 'name') && (
        <p role="alert" className="text-sm font-semibold text-correction">
          {error instanceof NetworkError ? 'Creating a workspace needs a connection.' : error.message}
        </p>
      )}
      <Button type="submit" variant="primary" busy={busy} className="self-start max-[14rem]:h-auto max-[14rem]:min-h-11 max-[14rem]:whitespace-normal max-[14rem]:py-2">
        {busy ? 'Creating…' : 'Create workspace'}
      </Button>
    </form>
  );
}

function WorkspaceStack({ workspaces }) {
  return (
    <SheetStack>
      {workspaces.map((workspace) => (
        <Sheet key={workspace.id} id={workspace.id} className="flex items-baseline justify-between gap-4 px-4 sm:px-5">
          <div className="min-w-0">
            <h2 dir="auto" className="text-left font-writing text-lg font-[620] leading-6">
              <Link to={`/w/${workspace.id}`} aria-describedby={`${workspace.id}-facts`} title={workspace.name} className={`block truncate group-hover:text-carbon ${COVERING_LINK}`}>
                {workspace.name}
              </Link>
            </h2>
            <p id={`${workspace.id}-facts`} className="text-sm leading-6 text-graphite">
              {workspace.documentCount} {workspace.documentCount === 1 ? 'document' : 'documents'}, {workspace.memberCount}{' '}
              {workspace.memberCount === 1 ? 'person' : 'people'}
            </p>
          </div>
          <p className="flex-none text-sm capitalize text-graphite">{workspace.role}</p>
        </Sheet>
      ))}
    </SheetStack>
  );
}

export function WorkspacesPage() {
  const { user } = useAuth();
  const workspaces = useWorkspaces();
  useRetryOnline(workspaces);
  const [params] = useSearchParams();
  const creating = params.get('new') === '1';

  if (workspaces.status === 'loading' || workspaces.status === 'idle') return <DeskMessage title="Opening your workspaces…" />;
  if (workspaces.status === 'error' && !workspaces.data) {
    return (
      <DeskMessage title="Your workspaces couldn’t be loaded" action={<Button onClick={workspaces.reload}>Try again</Button>}>
        {workspaces.error instanceof NetworkError ? 'You’re offline and no workspace list is saved on this device yet.' : workspaces.error.message}
      </DeskMessage>
    );
  }

  const list = workspaces.data;
  const first = list.length === 0;
  const Title = creating ? 'h2' : 'h1';
  const last = deviceMemory.lastWorkspace(user.id);
  if (!creating && list.some((workspace) => workspace.id === last)) return <Navigate to={`/w/${last}`} replace />;

  return (
    <div className="min-h-dvh bg-desk">
      <header className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 pt-3 sm:pt-6">
        <Brand to="/w" />
        <div className="flex items-center">
          <ThemeMenu className="max-sm:hidden" />
          <AccountMenu />
        </div>
      </header>
      <main id="main" className="mx-auto flex max-w-2xl flex-col gap-10 px-4 pb-10 pt-6">
        {(first || creating) && (
          <section aria-labelledby="new-workspace" className="rounded-sheet bg-sheet px-4 py-5 shadow-sheet sm:px-8 sm:py-7">
            <h1 id="new-workspace" className="text-2xl font-bold">
              {first ? 'Start a workspace' : 'New workspace'}
            </h1>
            <p className="mb-5 mt-1 max-w-prose text-graphite">A workspace holds documents and the people you write them with. You can invite others once it exists.</p>
            <CreateWorkspaceForm autoFocus />
          </section>
        )}
        {!first && (
          <section aria-labelledby="your-workspaces">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
              <div>
                <Title id="your-workspaces" className={creating ? 'text-xl font-bold' : 'text-2xl font-bold'}>
                  Your workspaces
                </Title>
                {workspaces.source === 'device' && <p className="text-graphite">As saved on this device{workspaces.savedAt ? ` at ${shortDateTime(workspaces.savedAt)}` : ''}.</p>}
              </div>
              {!creating && (
                <ButtonLink to="/w?new=1" variant="primary">
                  <Plus aria-hidden="true" size={18} /> New workspace
                </ButtonLink>
              )}
            </div>
            <WorkspaceStack workspaces={list} />
          </section>
        )}
      </main>
    </div>
  );
}
