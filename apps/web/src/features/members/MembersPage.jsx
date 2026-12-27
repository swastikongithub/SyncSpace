import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { can } from '@syncspace/shared/roles';
import { useAuth } from '../../app/auth.jsx';
import { useLocalData } from '../../app/local-data.jsx';
import { api, NetworkError } from '../../lib/api.js';
import { useOnline } from '../../lib/online.js';
import { invalidate, setData } from '../../lib/resource.js';
import { shortDateTime } from '../../lib/time.js';
import { useAnnounce } from '../../ui/Announcer.jsx';
import { Button } from '../../ui/Button.jsx';
import { plyClass } from '../../ui/Ply.jsx';
import { useInvitations, useMembers } from '../data.js';
import { useWorkspaceContext } from '../shell/WorkspaceLayout.jsx';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { errorText } from './errors.js';
import { InviteForm } from './InviteForm.jsx';
import { RoleMenu } from './RoleMenu.jsx';
import { ROLE } from './roles.js';
import { WorkspaceSettings } from './WorkspaceSettings.jsx';

const people = (count) => `${count} ${count === 1 ? 'person' : 'people'}`;

/** You first, then everyone by name: a long list is read to find someone. */
function inOrder(members, userId) {
  return [...members].sort((a, b) => Number(b.user.id === userId) - Number(a.user.id === userId) || a.user.name.localeCompare(b.user.name));
}

/** One person's line. `email` is null where addresses are not shown, which makes the line shorter. */
function Row({ name, email, children }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2 sm:px-5">
      <div className="min-w-0">{name}</div>
      <div className={email === null ? '' : 'sm:row-span-2'}>{children}</div>
      {email !== null && <div className="col-span-2 min-w-0 pb-1 pl-6 text-sm text-graphite [overflow-wrap:anywhere] sm:col-span-1">{email}</div>}
    </li>
  );
}

/** Holds a person's place, at the size their line will have, until the list arrives. */
function RowToCome({ manage }) {
  const words = <span className="inline-block h-[0.6em] rounded-sheet bg-ink/8" />;
  return (
    <Row
      name={<span className="flex h-6 items-center gap-2 before:h-5 before:w-4 before:flex-none before:rounded-sheet before:bg-ink/8 [&>span]:w-32">{words}</span>}
      email={manage ? <span className="flex h-[1.45em] items-center [&>span]:w-44">{words}</span> : null}
    >
      <span className="block h-11" />
    </Row>
  );
}

function PersonName({ person, self }) {
  return (
    <span className="flex items-start gap-2">
      <span aria-hidden="true" className={`mt-0.5 h-5 w-4 flex-none rounded-sheet border border-ply-ink/45 bg-ply ${plyClass(person.ply)}`} />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <span className="font-semibold">{person.name}</span>
        {self && <span className="text-graphite"> (you)</span>}
      </span>
    </span>
  );
}

function Waiting({ invitations, onWithdraw }) {
  return (
    <section aria-labelledby="waiting-heading" className="flex flex-col gap-3">
      <div>
        <h2 id="waiting-heading" tabIndex={-1} className="scroll-mt-20 text-lg font-bold">
          Waiting to join
        </h2>
        <p className="max-w-[65ch] text-graphite">Lost a link? Invite the same address again: the old link stops working and you get a new one.</p>
      </div>
      <ul className="flex flex-col divide-y divide-rule border-y border-rule">
        {invitations.map((invitation) => (
          <li key={invitation.id} className="flex items-center gap-3 py-2">
            <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <p className="font-semibold">{invitation.email}</p>
              <p className="text-sm text-graphite">
                {ROLE[invitation.role].name}, until {shortDateTime(invitation.expiresAt)}
              </p>
            </div>
            <Button size="sm" variant="quiet" className="-mr-3 flex-none sm:mr-0" onClick={() => onWithdraw(invitation)}>
              Withdraw<span className="sr-only"> the invitation for {invitation.email}</span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function MembersPage() {
  const { workspace, role } = useWorkspaceContext();
  const { user } = useAuth();
  const { pendingDocs } = useLocalData();
  const announce = useAnnounce();
  const navigate = useNavigate();
  const online = useOnline();
  const workspaceId = workspace?.id;
  const manage = can(role, 'members.manage');
  const members = useMembers(workspaceId);
  const invitations = useInvitations(workspaceId, manage);
  const [created, setCreated] = useState(null); // the invitation just made, with its link
  const [saving, setSaving] = useState({}); // user id -> the role on its way to the server
  const [asking, setAsking] = useState(null); // { what: 'remove' | 'leave' | 'step-down', member?, role? }
  const withdrawing = useRef(new Set());
  const heading = useRef(null);
  const [handled, setHandled] = useState(0);

  // The list has no copy on this device, so it is asked for again as soon as there is a connection.
  const reconnected = useEffectEvent(() => {
    if (members.status === 'error') void members.reload();
    if (invitations.status === 'error') void invitations.reload();
  });
  useEffect(() => {
    if (online) reconnected();
  }, [online]);

  // What was pressed is gone with the person or invitation it belonged to: carry on from the heading.
  useEffect(() => {
    if (handled > 0) heading.current?.focus();
  }, [handled]);

  if (!workspace) {
    return (
      <main id="main" aria-busy="true" className="mx-auto w-full max-w-3xl px-4 pt-6 sm:px-8">
        <h1 className="mt-9 text-2xl font-bold">Members</h1>
      </main>
    );
  }

  /** Someone else may have changed our own role, or removed us: find out rather than guess. */
  function refresh() {
    invalidate('workspace');
    invalidate(`members:${workspaceId}`);
  }

  async function changeRole(member, next) {
    const { id, name } = member.user;
    setSaving((current) => ({ ...current, [id]: next }));
    try {
      await api.patch(`/workspaces/${workspaceId}/members/${id}`, { role: next });
      setData(`members:${workspaceId}`, (list) => list?.map((item) => (item.user.id === id ? { ...item, role: next } : item)));
      announce(`${id === user.id ? 'You are' : `${name} is`} now ${ROLE[next].one}.`);
      if (id === user.id) refresh();
    } finally {
      setSaving(({ [id]: _, ...rest }) => rest);
    }
  }

  function chooseRole(member, next) {
    if (member.user.id === user.id) {
      setAsking({ what: 'step-down', member, role: next });
      return;
    }
    changeRole(member, next).catch((failure) => {
      announce(errorText(failure, `${member.user.name}’s role could not be changed.`), { urgent: true });
      refresh();
    });
  }

  async function remove(member) {
    await api.delete(`/workspaces/${workspaceId}/members/${member.user.id}`).catch((failure) => {
      refresh(); // they may be gone already, or we may no longer be an owner
      throw failure;
    });
    setData(`members:${workspaceId}`, (list) => list?.filter((item) => item.user.id !== member.user.id));
    invalidate('workspace');
    announce(`${member.user.name} no longer has access to ${workspace.name}.`);
    setAsking(null);
    setHandled((count) => count + 1);
  }

  async function leave() {
    await api.delete(`/workspaces/${workspaceId}/members/${user.id}`);
    invalidate('workspaces');
    announce(`You left ${workspace.name}.`);
    navigate('/w', { replace: true });
  }

  async function withdraw(invitation) {
    if (withdrawing.current.has(invitation.id)) return;
    withdrawing.current.add(invitation.id);
    try {
      await api.delete(`/workspaces/${workspaceId}/invitations/${invitation.id}`);
      setData(`invitations:${workspaceId}`, (list) => list?.filter((item) => item.id !== invitation.id));
      if (created?.id === invitation.id) setCreated(null);
      announce(`The invite link for ${invitation.email} no longer works.`);
      setHandled((count) => count + 1);
    } catch (failure) {
      announce(errorText(failure, 'The invitation could not be withdrawn.'), { urgent: true });
      invalidate(`invitations:${workspaceId}`);
    } finally {
      withdrawing.current.delete(invitation.id);
    }
  }

  const list = members.data ? inOrder(members.data, user.id) : null;
  const count = list?.length ?? workspace.memberCount ?? 0;
  const soleOwner = role === 'owner' && list?.filter((member) => member.role === 'owner').length === 1;
  const waiting = (manage && invitations.data) || [];
  const unsent = pendingDocs.filter((meta) => meta.workspaceId === workspaceId).length;
  const close = () => setAsking(null);

  return (
    <main id="main" className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pb-12 pt-6 sm:px-8">
      <div>
        <Link
          to={`/w/${workspaceId}`}
          className="-my-1 inline-flex min-h-11 items-center font-semibold text-carbon underline-offset-2 [overflow-wrap:anywhere] hover:underline"
        >
          {workspace.name}
        </Link>
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold">Members</h1>
            <p className="text-graphite">
              {people(count)}. You’re {ROLE[role].one}
              {manage ? '.' : ': only an owner can invite people or change roles.'}
            </p>
          </div>
          {manage && <WorkspaceSettings workspace={workspace} />}
        </div>
      </div>

      {manage && (
        <InviteForm
          workspaceId={workspaceId}
          created={created}
          onCreated={(invitation) => {
            setCreated(invitation);
            invalidate(`invitations:${workspaceId}`);
          }}
        />
      )}

      <section aria-labelledby="members-heading" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <h2 id="members-heading" ref={heading} tabIndex={-1} className="scroll-mt-20 text-lg font-bold">
            People in this workspace
          </h2>
          {waiting.length > 0 && (
            <a href="#waiting-heading" className="-my-2.5 inline-flex min-h-11 flex-none items-center font-semibold text-carbon underline-offset-2 hover:underline">
              {waiting.length} waiting<span className="sr-only"> to join</span>
            </a>
          )}
        </div>
        {members.status === 'error' && !list ? (
          <div role="alert" className="flex flex-col items-start gap-3 rounded-sheet bg-sheet p-4 shadow-sheet sm:p-5">
            <p>
              {members.error instanceof NetworkError && !online
                ? 'This list isn’t kept on this device. It appears here when you’re back online.'
                : errorText(members.error, 'The list of people could not be loaded.')}
            </p>
            {online && (
              <Button size="sm" onClick={() => members.reload()}>
                Try again
              </Button>
            )}
          </div>
        ) : (
          <ul aria-busy={!list} className="flex flex-col divide-y divide-rule rounded-sheet bg-sheet shadow-sheet">
            {list
              ? list.map((member) => {
                  const self = member.user.id === user.id;
                  return (
                    <Row key={member.user.id} name={<PersonName person={member.user} self={self} />} email={manage ? (member.user.email ?? '') : null}>
                      {manage ? (
                        <RoleMenu
                          person={member.user}
                          self={self}
                          role={saving[member.user.id] ?? member.role}
                          busy={Boolean(saving[member.user.id])}
                          locked={
                            !online
                              ? 'Changing who is here needs a connection.'
                              : self && soleOwner
                                ? 'You’re the only owner. Make someone else an owner before you change your own role.'
                                : null
                          }
                          onChange={(next) => chooseRole(member, next)}
                          onRemove={() => setAsking({ what: 'remove', member })}
                        />
                      ) : (
                        <span className="flex h-11 items-center text-graphite">{ROLE[member.role].name}</span>
                      )}
                    </Row>
                  );
                })
              : Array.from({ length: count }, (_, index) => <RowToCome key={index} manage={manage} />)}
          </ul>
        )}
        {/* Its height is kept while the list is on its way, when it isn't known who can leave. */}
        <div className="flex min-h-11 items-center">
          {soleOwner && <p className="max-w-[65ch] text-graphite">You’re the only owner. Make someone else an owner before you can leave.</p>}
          {list && !soleOwner && (
            <Button variant="quiet" size="sm" className="-ml-3" onClick={() => setAsking({ what: 'leave' })}>
              Leave this workspace…
            </Button>
          )}
        </div>
      </section>

      {/* How many are waiting isn't known until they arrive, so they are last, with nothing below to push. */}
      {waiting.length > 0 && <Waiting invitations={waiting} onWithdraw={withdraw} />}
      {manage && invitations.status === 'error' && !invitations.data && online && (
        <p role="alert" className="text-correction">
          {errorText(invitations.error, 'The list of invitations could not be loaded.')}
        </p>
      )}

      <ConfirmDialog
        open={asking?.what === 'remove'}
        onClose={close}
        title={`Remove ${asking?.member?.user.name}?`}
        keep="Keep them"
        act="Remove"
        busyLabel="Removing…"
        onAct={() => remove(asking.member)}
      >
        <p>They lose access to every document in {workspace.name} straight away, including any they have open.</p>
        <p>What they wrote stays, except edits that haven’t left their device yet.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={asking?.what === 'step-down'}
        onClose={close}
        title="Stop being an owner?"
        keep="Stay an owner"
        act={asking?.role ? `Become ${ROLE[asking.role].one}` : ''}
        busyLabel="Changing…"
        onAct={async () => {
          await changeRole(asking.member, asking.role);
          close();
        }}
      >
        <p>You can no longer invite or remove people, or change this workspace. Only another owner can make you an owner again.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={asking?.what === 'leave'}
        onClose={close}
        title={`Leave ${workspace.name}?`}
        keep="Stay"
        act="Leave workspace"
        busyLabel="Leaving…"
        onAct={leave}
      >
        <p>You lose access to its documents until an owner invites you again. What you wrote stays for the others.</p>
        {unsent > 0 && (
          <p className="font-semibold">
            {unsent === 1 ? 'One document here has' : `${unsent} documents here have`} edits that haven’t reached the server. If you leave now, the
            others never get them.
          </p>
        )}
      </ConfirmDialog>
    </main>
  );
}
