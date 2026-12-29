import { Link, useParams } from 'react-router';
import { usePageTitle } from '../auth/AuthPages.jsx';
import { useWorkspaceContext } from './WorkspaceLayout.jsx';

/** The top of a page inside a workspace: the way back to its documents, what the page is, and a sentence about it. */
export function PageHead({ title, action, children }) {
  const { workspaceId } = useParams();
  const { workspace } = useWorkspaceContext();
  const name = workspace?.name ?? 'Workspace';
  usePageTitle(`${title}, ${name} - SyncSpace`);
  return (
    <div>
      {/* 44 px to the touch, without pushing its words below where other pages begin. */}
      <Link to={`/w/${workspaceId}`} title={name} className="-mt-2.5 inline-flex min-h-11 max-w-full items-center font-semibold text-carbon underline-offset-2 hover:underline">
        <bdi className="truncate">{name}</bdi>
      </Link>
      {/* What can be done goes below the words when there is no room beside them (very large text). */}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-40">
          <h1 tabIndex={-1} className="text-2xl font-bold">
            {title}
          </h1>
          {children && <p className="mt-1 max-w-2xl text-graphite">{children}</p>}
        </div>
        {action}
      </div>
    </div>
  );
}
