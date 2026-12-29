// An invitation: who sent it, to which workspace, what it lets you do, and what happens next. It
// lies on the same lit table as the sign-in pages it leads to.
import { useEffect, useState } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router';
import { useAuth } from '../../app/auth.jsx';
import { api, ApiError } from '../../lib/api.js';
import { invalidate, useResource } from '../../lib/resource.js';
import { shortDateTime } from '../../lib/time.js';
import { Button, ButtonLink } from '../../ui/Button.jsx';
import { usePageTitle } from './AuthPages.jsx';
import { ANSWER_MS } from './registration.js';

const MAY = {
  owner: 'Read and edit documents, and manage the workspace and its people',
  editor: 'Read, write and organise documents',
  viewer: 'Read documents, without changing them',
};

/** True once `waiting` has lasted as long as an answer should take, counted anew for each `attempt`. */
function useOverdue(waiting, attempt = 0) {
  const [overdue, setOverdue] = useState(false);
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => setOverdue(true), ANSWER_MS);
    return () => {
      clearTimeout(timer);
      setOverdue(false);
    };
  }, [waiting, attempt]);
  return waiting && overdue;
}

function Slip({ title, busy, children }) {
  return (
    <div className="ss-sheet" aria-busy={busy || undefined}>
      <div className="ss-sheet-paper" />
      <p className="ss-sheet-tabs">
        <span className="ss-sheet-tab" aria-current="true">
          Invitation
        </span>
      </p>
      <div className="ss-sheet-head">
        <h1>{title}</h1>
      </div>
      {children}
    </div>
  );
}

const Actions = ({ children }) => <div className="ss-sheet-actions">{children}</div>;

export function InvitePage() {
  const { token } = useParams();
  const auth = useAuth();
  const stage = useOutletContext();
  const preview = useResource(`invite:${token}`, () => api.get(`/invitations/${token}`).then((body) => body.invitation));
  const [attempt, setAttempt] = useState(0);
  const slow = useOverdue(preview.status === 'loading' || preview.status === 'idle', attempt);
  const checkingSlow = useOverdue(auth.status === 'checking');
  const invitation = preview.data;
  usePageTitle(invitation ? `Join ${invitation.workspaceName} on SyncSpace` : 'Invitation to SyncSpace');

  const joined = invitation?.status === 'accepted' && auth.status === 'signed-in' && auth.user.email === invitation.email;
  const title = joined || invitation?.status === 'pending' ? invitation.workspaceName : null;
  const from = title && (invitation.invitedBy ?? null);
  useEffect(() => stage.set({ mode: 'invite', phase: joined ? 'success' : 'idle', progress: 0, title, from }), [stage, joined, title, from]);

  if (preview.status === 'error' || slow) {
    const unknown = preview.error instanceof ApiError && preview.error.status === 404;
    return (
      <Slip title={unknown ? 'This invitation link doesn’t work' : 'The invitation could not be opened'}>
        <p>
          {unknown
            ? 'Part of the link may be missing. Copy all of it, or ask whoever sent it for a new one.'
            : slow
              ? 'SyncSpace hasn’t answered yet. The link may be fine.'
              : preview.error instanceof ApiError
                ? 'Something went wrong on the server. The link may be fine.'
                : 'SyncSpace could not be reached. The link may be fine: check your connection.'}
        </p>
        <Actions>
          {unknown ? (
            <ButtonLink to="/">Go to SyncSpace</ButtonLink>
          ) : (
            <Button
              variant="primary"
              onClick={() => {
                setAttempt((n) => n + 1);
                void preview.reload();
              }}
            >
              Try again
            </Button>
          )}
        </Actions>
      </Slip>
    );
  }
  if (!invitation) {
    return (
      <Slip title="Opening your invitation…" busy>
        <div className="ss-sheet-room" />
      </Slip>
    );
  }
  return <Invitation key={token} token={token} invitation={invitation} reload={preview.reload} deciding={auth.status === 'checking' && !checkingSlow} stage={stage} />;
}

function Invitation({ token, invitation, reload, deciding, stage }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const here = `/invite/${token}`;
  const signedIn = auth.status === 'signed-in' && auth.user;
  const mine = signedIn && auth.user.email === invitation.email;

  if (invitation.status === 'accepted' && mine) {
    return (
      <Slip title={`You’ve already joined ${invitation.workspaceName}`}>
        <p>You accepted this invitation as {invitation.email}.</p>
        <Actions>
          <ButtonLink to="/w" variant="primary">
            Open your workspaces
          </ButtonLink>
        </Actions>
      </Slip>
    );
  }
  if (invitation.status !== 'pending') {
    const reason = { accepted: 'has already been used', revoked: 'was withdrawn', expired: 'has expired' }[invitation.status];
    const perhapsYou = invitation.status === 'accepted' && !signedIn;
    return (
      <Slip title={`This invitation ${reason}`}>
        {perhapsYou && (
          <p>
            If you used it, sign in as {invitation.email} to open {invitation.workspaceName}.
          </p>
        )}
        <p>
          {perhapsYou ? 'If you didn’t, ask' : 'Ask'} {invitation.invitedBy ?? 'the person who invited you'} for a new link
          {perhapsYou ? '' : ` to ${invitation.workspaceName}`}.
        </p>
        <Actions>
          {perhapsYou ? (
            <ButtonLink to="/signin" state={{ email: invitation.email }} variant="primary">
              Sign in
            </ButtonLink>
          ) : (
            <ButtonLink to="/">Go to SyncSpace</ButtonLink>
          )}
        </Actions>
      </Slip>
    );
  }

  async function accept() {
    setBusy(true);
    setError(null);
    stage.set({ phase: 'busy' });
    const giveUp = new AbortController();
    const silence = setTimeout(() => giveUp.abort(), ANSWER_MS);
    try {
      const result = await api.post(`/invitations/${token}/accept`, undefined, { signal: giveUp.signal });
      stage.set({ phase: 'success' });
      invalidate('workspaces');
      navigate(`/w/${result.workspaceId}`, { replace: true });
    } catch (failure) {
      stage.jolt();
      setBusy(false);
      const known = failure instanceof ApiError && failure.status < 500;
      setError(known ? failure.message : 'SyncSpace didn’t answer, so we don’t know yet whether you’ve joined. Try again: you can’t join twice.');
      // The invitation itself knows: it may have been used, by us just now or withdrawn meanwhile.
      if (!known || failure.status === 409) void reload();
    } finally {
      clearTimeout(silence);
    }
  }

  const next = `?next=${encodeURIComponent(here)}`;
  const state = { email: invitation.email };
  return (
    <Slip title={`Join ${invitation.workspaceName}`}>
      <dl className="ss-sheet-lines">
        {invitation.invitedBy && (
          <div>
            <dt>From</dt>
            <dd>{invitation.invitedBy}</dd>
          </div>
        )}
        <div>
          <dt>For</dt>
          <dd>{invitation.email}</dd>
        </div>
        <div>
          <dt>You can</dt>
          <dd>{MAY[invitation.role]}</dd>
        </div>
        <div>
          <dt>Works until</dt>
          <dd>{shortDateTime(invitation.expiresAt)}</dd>
        </div>
      </dl>

      {deciding ? (
        <div className="ss-sheet-room" aria-busy="true" />
      ) : mine ? (
        <>
          <p>You’re signed in as {auth.user.name}. Joining opens the workspace.</p>
          <Actions>
            <Button variant="primary" onClick={accept} busy={busy}>
              {busy ? 'Joining…' : `Join as ${invitation.role}`}
            </Button>
          </Actions>
        </>
      ) : signedIn ? (
        <SwitchAccount invitation={invitation} next={next} state={state} />
      ) : (
        <>
          <p>Sign in with that email address, or create an account with it. You’ll come back here to join.</p>
          <Actions>
            <ButtonLink to={`/signin${next}`} state={state} variant="primary">
              Sign in to accept
            </ButtonLink>
            <ButtonLink to={`/register${next}`} state={state}>
              Create an account
            </ButtonLink>
          </Actions>
        </>
      )}
      {error && (
        <p role="alert" className="ss-sheet-problem">
          {error}
        </p>
      )}
    </Slip>
  );
}

function SwitchAccount({ invitation, next, state }) {
  const auth = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      <p>
        You’re signed in as {auth.user.email}. <strong>This invitation is for {invitation.email}.</strong>
      </p>
      <Actions>
        <Button
          variant="primary"
          busy={busy}
          onClick={async () => {
            setBusy(true);
            setFailed(false);
            try {
              await auth.signOut();
              navigate(`/signin${next}`, { state });
            } catch {
              setFailed(true);
              setBusy(false);
            }
          }}
        >
          {busy ? 'Signing out…' : 'Sign out and switch account'}
        </Button>
      </Actions>
      {failed && (
        <p role="alert" className="ss-sheet-problem">
          Signing out didn’t work. Try again.
        </p>
      )}
    </>
  );
}
