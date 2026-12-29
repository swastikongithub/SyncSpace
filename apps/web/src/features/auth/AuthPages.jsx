// Sign in, create an account, and answer an invitation. One layout holds the three, so the lit
// table behind the form (LitTable.jsx) goes on as you move between them. The form is one sheet with
// two tabs: what both have in common stays, and keeps what was typed. See docs/design.md, "Sign-in pages".
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link, Navigate, Outlet, useLocation, useSearchParams } from 'react-router';
import { LIMITS } from '@syncspace/shared/limits';
import { useAuth } from '../../app/auth.jsx';
import { useOnline } from '../../lib/online.js';
import { Brand } from '../../ui/Brand.jsx';
import { Button } from '../../ui/Button.jsx';
import { byKeyboard, gsap, reducedMotion, TIME, useGSAP } from '../../ui/motion.js';
import { ThemeMenu } from '../../ui/ThemeMenu.jsx';
import { Field, PasswordField } from './AuthFields.jsx';
import { LitTable } from './LitTable.jsx';
import { ANSWER_MS, checkForm, createAuthStage, describeFailure, describeSilence, formProgress, leavesDoubt, safeNext } from './registration.js';
import './auth.css';

/** The copy slides into line, and the app opens. No longer than the slide itself, and at once after Enter. */
const intoLine = () => new Promise((resolve) => setTimeout(resolve, byKeyboard() || reducedMotion() ? 0 : TIME.register * 1000));

export function usePageTitle(title) {
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => {
      document.title = previous;
    };
  }, [title]);
}

/** The route element for /signin, /register and /invite/:token. */
export function AuthLayout() {
  const auth = useAuth();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const mode = pathname.startsWith('/invite') ? 'invite' : pathname.startsWith('/register') ? 'register' : 'signin';
  const [stage] = useState(() => createAuthStage({ mode }));

  // Signed in (already, or just now on this page): open the app.
  if (mode !== 'invite' && auth.status === 'signed-in') return <Navigate to={safeNext(params.get('next'))} replace />;

  return (
    <div className="ss-auth">
      <LitTable stage={stage} />
      <header className="ss-auth-bar">
        <Brand />
        <ThemeMenu />
      </header>
      <main id="main" className="ss-auth-main">
        {mode === 'invite' ? <Outlet context={stage} /> : <AccountSheet mode={mode} stage={stage} />}
        <p className="ss-auth-foot">
          New to SyncSpace? <Link to="/">See how it works</Link>
        </p>
      </main>
    </div>
  );
}

/**
 * Sends the form. An answer that takes longer than ANSWER_MS is reported as missing, but still
 * counts if it comes: the server may have signed this browser in. Trying again gives up on the
 * earlier request. If that one had created the account after all, "already exists" is our own
 * doing, so the same details are used to sign in to it.
 */
function useAccountSubmit(stage, mode) {
  const auth = useAuth();
  const [problem, setProblem] = useState(null);
  const request = useRef(null);
  const inDoubt = useRef(null); // the address of a registration whose outcome is unknown

  async function send({ name, email, password }, options) {
    if (mode === 'signin') return auth.signIn({ email, password }, options);
    try {
      return await auth.register({ name, email, password }, options);
    } catch (error) {
      if (error.code !== 'email_taken' || inDoubt.current !== email.trim().toLowerCase()) throw error;
      return auth.signIn({ email, password }, options).catch((failure) => {
        throw failure.code === 'invalid_credentials' ? error : failure;
      });
    }
  }

  async function submit(values) {
    const fail = (found) => {
      setProblem({ mode, ...found });
      // The person may be on the other tab by now; it has nothing to do with that one.
      if (stage.get().mode === mode) stage.jolt();
    };
    const fields = checkForm(mode, values);
    if (fields) return fail({ fields });
    if (navigator.onLine === false) return fail({ offline: true });

    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const doubt = () => {
      if (mode === 'register') inDoubt.current = values.email.trim().toLowerCase();
    };
    setProblem(null);
    stage.set({ phase: 'busy' });
    const silence = setTimeout(() => {
      doubt();
      fail({ message: describeSilence(mode), again: true });
    }, ANSWER_MS);
    try {
      await send(values, {
        signal: controller.signal,
        beforeCommit: () => {
          clearTimeout(silence);
          setProblem(null);
          stage.set({ phase: 'success' });
          return intoLine();
        },
      });
    } catch (error) {
      if (controller.signal.aborted) return undefined;
      if (leavesDoubt(error)) doubt();
      fail({ ...describeFailure(mode, error), again: leavesDoubt(error) });
    } finally {
      clearTimeout(silence);
    }
    return undefined;
  }

  const clear = (field) => setProblem((current) => (current?.fields?.[field] ? { ...current, fields: { ...current.fields, [field]: undefined } } : current));
  return { submit, clear, problem: problem?.mode === mode ? problem : null };
}

/** Where each part of the sheet is seen now, moving or not. */
function seen(sheet) {
  const { top } = sheet.getBoundingClientRect();
  return Object.fromEntries(
    [...sheet.querySelectorAll('[data-part]')].map((part) => {
      const box = part.getBoundingClientRect();
      return [part.dataset.part, { top: box.top - top, height: box.height }];
    }),
  );
}

/**
 * Changing tabs: the parts both forms share slide from where they are seen to where they belong,
 * the sheet's lower edge with them, and the new field comes up in the room they leave. From the
 * keyboard, or with the browser's Back button, everything is simply there.
 * @returns a function to call just before the change
 */
function useTabMotion(sheet, mode) {
  const before = useRef(null);
  useGSAP(
    () => {
      const from = before.current;
      before.current = null;
      const parts = [...sheet.current.querySelectorAll('[data-part]')];
      gsap.killTweensOf(parts);
      gsap.set(parts, { clearProps: 'transform,opacity' });
      if (!from) return;
      const to = seen(sheet.current);
      const moving = gsap.timeline({ defaults: { duration: TIME.register, overwrite: 'auto' } });
      for (const part of parts) {
        const id = part.dataset.part;
        if (id === 'paper') moving.fromTo(part, { scaleY: from.paper.height / to.paper.height }, { scaleY: 1 }, 0);
        else if (from[id]) moving.fromTo(part, { y: from[id].top - to[id].top }, { y: 0 }, 0);
        else moving.fromTo(part, { opacity: 0, y: 8 }, { opacity: 1, y: 0 }, 0);
      }
    },
    { dependencies: [mode], scope: sheet },
  );
  return () => {
    before.current = byKeyboard() || reducedMotion() ? null : seen(sheet.current);
  };
}

function Tabs({ mode, onChange }) {
  const { state } = useLocation();
  const [params] = useSearchParams();
  const next = params.get('next');
  const suffix = next ? `?next=${encodeURIComponent(safeNext(next))}` : '';
  const tab = (to, words) => (
    <Link to={`/${to}${suffix}`} state={state} replace onClick={onChange} aria-current={mode === to ? 'page' : undefined} className="ss-sheet-tab">
      {words}
    </Link>
  );
  return (
    <nav aria-label="Account" className="ss-sheet-tabs">
      {tab('signin', 'Sign in')}
      {tab('register', 'Create account')}
    </nav>
  );
}

const WORDS = {
  signin: { title: 'Sign in to SyncSpace', page: 'Sign in to SyncSpace', send: 'Sign in', busy: 'Signing in…', done: 'Signed in' },
  register: { title: 'Create your account', page: 'Create a SyncSpace account', send: 'Create account', busy: 'Creating your account…', done: 'Account created' },
};

/** What to know before starting, if there is anything. */
function Lede({ mode, auth }) {
  const [params] = useSearchParams();
  if (mode === 'register') {
    const invited = safeNext(params.get('next')).startsWith('/invite/');
    return <p>{invited ? 'Next, you’ll come back to your invitation and join.' : 'Next, you’ll name a workspace, the place for your documents, and start writing.'}</p>;
  }
  if (auth.serverSignOutPending) {
    return (
      <p role="status" className="ss-sheet-news">
        <strong>Signed out on this device.</strong> You were offline, so the server hasn’t ended your session yet. It will as soon as this browser is online.
      </p>
    );
  }
  if (auth.serverSignOutDone) {
    return (
      <p role="status" className="ss-sheet-news">
        <strong>Signed out.</strong> The server has ended your session too.
      </p>
    );
  }
  if (auth.endedFor) {
    return (
      <p role="status" className="ss-sheet-news">
        <strong>Your session ended.</strong> Sign in again as {auth.endedFor.name} to send any changes saved on this device.
      </p>
    );
  }
  if (auth.status === 'offline') {
    return (
      <p role="status" className="ss-sheet-news">
        <strong>SyncSpace can’t be reached.</strong> You’re still signed in on this device as {auth.user.name}. <Link to="/w">Open your documents</Link>
      </p>
    );
  }
  // Holds the place of whichever of the above the answer turns out to be.
  if (auth.status === 'checking' && auth.user) return <p className="ss-sheet-news">Checking whether you’re still signed in…</p>;
  return null;
}

function AccountSheet({ mode, stage }) {
  const auth = useAuth();
  const online = useOnline();
  const { state } = useLocation();
  const { phase } = useSyncExternalStore(stage.subscribe, stage.get);
  const [name, setName] = useState('');
  const [typedEmail, setEmail] = useState(null);
  const [passwords, setPasswords] = useState({ signin: '', register: '' });
  const email = typedEmail ?? state?.email ?? auth.endedFor?.email ?? '';
  const password = passwords[mode];
  const { submit, clear, problem } = useAccountSubmit(stage, mode);
  const sheet = useRef(null);
  const form = useRef(null);
  const beforeTab = useTabMotion(sheet, mode);
  const words = WORDS[mode];
  usePageTitle(words.page);

  const progress = formProgress(mode, { name, email, password });
  useEffect(() => stage.set({ mode, phase: 'idle' }), [stage, mode]);
  useEffect(() => stage.set({ progress, name }), [stage, progress, name]);

  // To the first wrong field, each time an attempt finds one.
  const wrong = problem?.fields;
  const attempt = useRef(null);
  useEffect(() => {
    if (!wrong || attempt.current === stage.get().jolts) return;
    attempt.current = stage.get().jolts;
    form.current.querySelector('[aria-invalid]')?.focus();
  }, [wrong, stage]);

  const working = phase === 'busy' || phase === 'success';
  const change = (field, set) => (event) => {
    set(event.target.value);
    clear(field);
  };
  const remaining = LIMITS.passwordMin - password.length;
  const offline = !online && (problem?.offline ? 'You’re offline, so nothing was sent. Connect, then try again.' : `You’re offline. ${mode === 'signin' ? 'Signing in' : 'Creating an account'} needs a connection.`);
  const demoAccounts = mode === 'signin' && import.meta.env.VITE_DEMO_ACCOUNTS ? JSON.parse(import.meta.env.VITE_DEMO_ACCOUNTS) : null;

  return (
    <div ref={sheet} className="ss-sheet" data-phase={phase}>
      <div className="ss-sheet-paper" data-part="paper" />
      <Tabs mode={mode} onChange={beforeTab} />
      <div className="ss-sheet-head">
        <h1>{words.title}</h1>
        <Lede mode={mode} auth={auth} />
      </div>

      <form
        ref={form}
        className="ss-sheet-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!working) void submit({ name, email, password });
        }}
      >
        {mode === 'register' && (
          <div data-part="name">
            <Field
              name="name"
              label="Your name"
              autoComplete="name"
              enterKeyHint="next"
              maxLength={LIMITS.userNameMax}
              value={name}
              onChange={change('name', setName)}
              error={wrong?.name}
              hint="People you write with see it beside your words."
              required
            />
          </div>
        )}
        <div data-part="email">
          <Field
            name="email"
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            maxLength={LIMITS.emailMax}
            value={email}
            onChange={change('email', setEmail)}
            error={wrong?.email}
            required
          />
        </div>
        <div data-part="password">
          <PasswordField
            // Another kind of password: a field of its own, so password managers see which.
            key={mode}
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            enterKeyHint="go"
            maxLength={LIMITS.passwordMax}
            minLength={mode === 'register' ? LIMITS.passwordMin : undefined}
            value={password}
            onChange={change('password', (value) => setPasswords((current) => ({ ...current, [mode]: value })))}
            error={wrong?.password}
            hint={
              mode === 'signin'
                ? undefined
                : password.length === 0
                  ? `At least ${LIMITS.passwordMin} characters. A short phrase works well.`
                  : remaining > 0
                    ? `${remaining} more ${remaining === 1 ? 'character' : 'characters'}.`
                    : 'Long enough.'
            }
            required
          />
        </div>
        <div data-part="send" className="ss-sheet-send">
          <Button type="submit" variant="primary" busy={working} className="ss-auth-submit" data-phase={phase}>
            {phase === 'busy' ? words.busy : phase === 'success' ? words.done : problem?.again ? 'Try again' : words.send}
          </Button>
          {/* Below the button, so an answer moves nothing anyone is about to press. */}
          {problem?.message && (
            <p role="alert" className="ss-sheet-problem">
              {problem.message}{' '}
              {problem.taken && (
                <Link to={`/signin${window.location.search}`} state={state} replace onClick={beforeTab}>
                  Sign in instead
                </Link>
              )}
            </p>
          )}
          {offline && !problem?.message && (
            <p key={String(problem?.offline)} role={problem?.offline ? 'alert' : 'status'} className="ss-sheet-problem ss-sheet-problem--offline">
              {offline}
            </p>
          )}
        </div>
      </form>

      {demoAccounts && (
        <section className="ss-sheet-demo" aria-labelledby="ss-demo-title">
          <h2 id="ss-demo-title">Demo accounts</h2>
          <ul>
            {demoAccounts.map((account) => (
              <li key={account.email}>
                <button
                  type="button"
                  onClick={() => {
                    setEmail(account.email);
                    setPasswords((current) => ({ ...current, signin: account.password }));
                  }}
                >
                  <span>{account.label}</span> <span>{account.email}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
