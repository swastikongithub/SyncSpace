import { useEffect, useLayoutEffect } from 'react';
import { Outlet, useMatch, useOutletContext, useParams } from 'react-router';
import { useAuth } from '../../app/auth.jsx';
import { DeskMessage } from '../../app/RootLayout.jsx';
import { ApiError, NetworkError } from '../../lib/api.js';
import { deviceMemory } from '../../lib/device-memory.js';
import { Button, ButtonLink } from '../../ui/Button.jsx';
import { useRetryOnline, useWorkspace } from '../data.js';
import { AppHeader } from './AppHeader.jsx';
import { DocumentTray } from './DocumentTray.jsx';

export function useWorkspaceContext() {
  return useOutletContext();
}

export function WorkspaceLayout() {
  const { workspaceId } = useParams();
  const { user } = useAuth();
  const workspace = useWorkspace(workspaceId);
  useRetryOnline(workspace);
  const inDocument = useMatch('/w/:workspaceId/d/:docId');

  useEffect(() => {
    if (workspace.data && user) deviceMemory.setLastWorkspace(user.id, workspaceId);
  }, [workspace.data, user, workspaceId]);

  // The scrollbar's place is kept, so the header stays still when a list grows past the window.
  useLayoutEffect(() => {
    const { style } = document.documentElement;
    style.scrollbarGutter = 'stable';
    return () => {
      style.scrollbarGutter = '';
    };
  }, []);

  if (workspace.status === 'error' && !workspace.data) {
    const missing = workspace.error instanceof ApiError && workspace.error.status === 404;
    if (missing && user) deviceMemory.setLastWorkspace(user.id, null);
    const unreachable = workspace.error instanceof NetworkError;
    return (
      <DeskMessage
        title={missing ? 'Workspace not found' : unreachable ? 'This workspace isn’t on this device' : 'This workspace couldn’t be opened'}
        action={
          <>
            {!missing && <Button onClick={workspace.reload}>Try again</Button>}
            <ButtonLink to="/w" variant="primary">
              See your workspaces
            </ButtonLink>
          </>
        }
      >
        {missing
          ? 'It may have been deleted, or you may no longer be a member.'
          : unreachable
            ? 'The server can’t be reached, and this workspace hasn’t been opened on this device before.'
            : workspace.error.message}
      </DeskMessage>
    );
  }

  const context = {
    workspace: workspace.data ?? null,
    role: workspace.data?.role ?? null,
    fromDevice: workspace.source === 'device',
  };

  return (
    <div className="flex min-h-dvh flex-col bg-desk">
      <AppHeader workspace={workspace.data} inDocument={Boolean(inDocument)} />
      <div className="flex min-h-0 flex-1">
        {inDocument && <DocumentTray workspaceId={workspaceId} role={context.role} activeId={inDocument.params.docId} />}
        {/* "Skip to content" stops below the header, which stays on top. */}
        <div className="min-w-0 flex-1 [&_main]:scroll-mt-14">
          <Outlet context={context} />
        </div>
      </div>
    </div>
  );
}
