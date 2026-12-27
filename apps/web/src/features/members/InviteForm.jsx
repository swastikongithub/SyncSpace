import { useId, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { INVITABLE_ROLES } from '@syncspace/shared/roles';
import { api, fieldError } from '../../lib/api.js';
import { copyText } from '../../lib/clipboard.js';
import { shortDateTime } from '../../lib/time.js';
import { useAnnounce } from '../../ui/Announcer.jsx';
import { Button } from '../../ui/Button.jsx';
import { RegistrationMark } from '../../ui/RegistrationMark.jsx';
import { SteadyLabel } from '../../ui/SteadyLabel.jsx';
import { SelectField, TextField } from '../../ui/TextField.jsx';
import { errorText } from './errors.js';
import { ROLE } from './roles.js';

/** A new invitation's link. The server keeps only a fingerprint of it, so it is shown once. */
function InviteLink({ invitation }) {
  const announce = useAnnounce();
  const field = useRef(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);

  async function copy() {
    clearTimeout(timer.current);
    if (await copyText(invitation.link)) {
      setCopied(true);
      announce('Invite link copied.', { visible: false });
      timer.current = setTimeout(() => setCopied(false), 2500);
    } else {
      field.current?.select();
      announce('This browser didn’t allow copying. The link is selected: copy it from there.', { urgent: true });
    }
  }

  return (
    <div className="-mx-4 -mb-4 flex flex-col gap-3 rounded-b-sheet border-t border-carbon/40 bg-carbon-wash p-4 sm:-mx-5 sm:-mb-5 sm:p-5">
      <div>
        <h3 className="font-bold [overflow-wrap:anywhere]">Link for {invitation.email}</h3>
        <p className="max-w-[65ch]">
          Send it to them now: it isn’t shown again. It lets them join once as {ROLE[invitation.role].one}, with that email address, until{' '}
          {shortDateTime(invitation.expiresAt)}.
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          ref={field}
          readOnly
          value={invitation.link}
          aria-label="Invite link"
          onFocus={(event) => event.target.select()}
          className="h-11 w-full min-w-0 rounded-md border border-rule-strong bg-sheet px-3 text-base"
        />
        <Button onClick={copy}>
          <SteadyLabel
            show={copied ? 'copied' : 'copy'}
            labels={{
              copy: (
                <>
                  <Copy aria-hidden="true" size={16} /> Copy link
                </>
              ),
              copied: (
                <>
                  <Check aria-hidden="true" size={16} /> Copied
                </>
              ),
            }}
          />
        </Button>
      </div>
    </div>
  );
}

/** `created`: the invitation just made here, with its link, or null. */
export function InviteForm({ workspaceId, created, onCreated }) {
  const announce = useAnnounce();
  const guide = useId();
  const emailField = useRef(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('editor');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  // Someone who is already here is a mistake in the address too, so it is said beside it.
  const emailError = fieldError(error, 'email') ?? (error?.code === 'already_member' ? error.message : undefined);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const { invitation, token } = await api.post(`/workspaces/${workspaceId}/invitations`, { email, role });
      onCreated({ ...invitation, link: `${window.location.origin}/invite/${token}` });
      setEmail('');
      announce(`The invite link for ${invitation.email} is ready to copy.`, { visible: false });
    } catch (failure) {
      setError(failure);
      if (failure.details || failure.code === 'already_member') emailField.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="invite-heading" className="flex flex-col gap-4 rounded-sheet bg-sheet p-4 shadow-sheet sm:p-5">
      <div>
        <h2 id="invite-heading" className="text-lg font-bold">
          Invite someone
        </h2>
        <p className="max-w-[65ch] text-graphite">You get a link to send them yourself. SyncSpace doesn’t email it.</p>
      </div>
      <form onSubmit={submit} noValidate className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-start">
        <TextField
          ref={emailField}
          label="Email address"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={emailError}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
        <SelectField label="Role" value={role} onChange={(event) => setRole(event.target.value)} aria-describedby={`${guide}-${role}`}>
          {INVITABLE_ROLES.map((value) => (
            <option key={value} value={value}>
              {ROLE[value].name}
            </option>
          ))}
        </SelectField>
        {/* In line with the fields, below where their labels sit, whether or not an error shows. */}
        <Button type="submit" variant="primary" aria-disabled={busy || undefined} className="sm:mt-[1.875rem]">
          <SteadyLabel
            show={busy ? 'busy' : 'create'}
            labels={{
              create: 'Create invite link',
              busy: (
                <>
                  <RegistrationMark state="sending" size={18} tone="current" /> Creating…
                </>
              ),
            }}
          />
        </Button>
      </form>
      {error && !emailError && (
        <p role="alert" className="font-semibold text-correction">
          {errorText(error, 'The invitation could not be created.')}
        </p>
      )}
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
        {INVITABLE_ROLES.map((value) => (
          <div key={value} className={`col-span-2 grid grid-cols-subgrid ${value === role ? 'text-ink' : 'text-graphite'}`}>
            <dt className={value === role ? 'font-bold' : ''}>{ROLE[value].name}</dt>
            <dd id={`${guide}-${value}`}>{ROLE[value].can}</dd>
          </div>
        ))}
      </dl>
      {created && <InviteLink key={created.id} invitation={created} />}
    </section>
  );
}
