// The public landing page. Its HTML carries everything a visitor needs; the light table beside it
// tells the same story with real copies of a page, and is loaded only when it can run. The story
// itself (table-story.js) arrives after the first paint. See docs/landing-page-design.md.
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import { Brand } from '../../ui/Brand.jsx';
import { ButtonLink } from '../../ui/Button.jsx';
import { gsap, reducedMotion, useGSAP } from '../../ui/motion.js';
import { RegistrationMark } from '../../ui/RegistrationMark.jsx';
import { ThemeMenu } from '../../ui/ThemeMenu.jsx';
import { DevicesSection } from './DevicesSection.jsx';
import { createStageStore } from './stage-store.js';
import { StageFrame } from './StageFrame.jsx';
import './landing.css';

const ReplicaDemo = lazy(() => import('./ReplicaDemo.jsx'));

const REPOSITORY = 'https://github.com/swastikongithub/SyncSpace';
const HEADLINE = 'Write together, even when the connection drops.';

/** What the table shows now, said without repeating the words beside it. */
function describeStage({ chapter, pages, lifted }) {
  if (chapter === 'hero' && lifted) return 'You lifted your copy. The two underneath say the same.';
  if (chapter === 'hero' && pages.you.slipped) return 'Your copy has a line the other two lack, so it lies out of line.';
  return {
    hero: 'Three copies of one page, exactly on top of each other.',
    together: 'Your caret is violet and Ana’s is rose. Every copy gets both lines.',
    offline: 'The violet line is only on your copy. Ana’s new line, at the top, is only on the others.',
    stored: 'Your line goes through the server to Ana, and turns black once the server has stored it.',
    history: 'Two earlier versions, beside the page everybody has now.',
    try: 'The copies you are editing, as they stand.',
  }[chapter];
}

/** Starts the story once the page has painted. Resolves to the demo's replicas. */
function useTableStory(store) {
  const [demo, setDemo] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stopped = false;
    let running = null;
    const begin = async () => {
      try {
        const { startTableStory } = await import('./table-story.js');
        if (stopped) return;
        running = startTableStory(store);
        setDemo(running.demo);
      } catch {
        if (!stopped) setFailed(true);
      }
    };
    const waiting = 'requestIdleCallback' in window ? window.requestIdleCallback(begin, { timeout: 500 }) : window.setTimeout(begin, 150);
    return () => {
      stopped = true;
      if ('cancelIdleCallback' in window) window.cancelIdleCallback(waiting);
      else window.clearTimeout(waiting);
      running?.stop();
      setDemo(null);
    };
  }, [store]);
  return { demo, failed };
}

function StageCaption({ store }) {
  const state = useSyncExternalStore(store.subscribe, store.get, store.get);
  return (
    <figcaption className="ss-stage-caption">
      <p>{describeStage(state)}</p>
      {state.chapter === 'hero' && !state.pages.you.slipped && (
        <button type="button" className="ss-stage-control" onClick={() => store.set({ lifted: !state.lifted })}>
          {state.lifted ? 'Put my copy back' : 'Lift my copy'}
        </button>
      )}
    </figcaption>
  );
}

function Header() {
  return (
    <header className="ss-landing-header">
      <div className="ss-landing-bar">
        <Brand />
        <nav aria-label="Page sections" className="ss-landing-nav">
          <a href="#together">How it works</a>
          <a href="#try">Try it</a>
          <a href="#app">The app</a>
        </nav>
        <div className="ss-landing-actions">
          <div className="ss-landing-theme">
            <ThemeMenu />
          </div>
          <Link to="/signin" className="ss-landing-signin">
            Sign in
          </Link>
          <ButtonLink to="/register" variant="primary" size="sm" className="ss-landing-cta">
            Create an account
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}

/** The headline arrives with its violet copy out of line, which slides into place and is gone. */
function Headline() {
  const copy = useRef(null);
  useGSAP(() => {
    if (reducedMotion()) return;
    const size = parseFloat(getComputedStyle(copy.current).fontSize);
    gsap
      .timeline({ delay: 0.25, defaults: { overwrite: false } })
      .fromTo(copy.current, { x: size * 0.09, y: size * -0.06, opacity: 0.8 }, { x: 0, y: 0, duration: 0.8, ease: 'power3.inOut' })
      .to(copy.current, { opacity: 0, duration: 0.3 });
  });
  return (
    <h1 id="hero-title" className="ss-h1">
      <span>{HEADLINE}</span>
      <span ref={copy} className="ss-h1-copy" aria-hidden="true">
        {HEADLINE}
      </span>
    </h1>
  );
}

function StatusSample({ state, children }) {
  return (
    <p className="ss-status-sample">
      <RegistrationMark state={state} size={22} />
      <span>{children}</span>
    </p>
  );
}

function Chapter({ id, title, children }) {
  return (
    <section id={id} data-chapter={id} aria-labelledby={`${id}-title`} className="ss-chapter">
      <h2 id={`${id}-title`} className="ss-h2">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function LandingPage() {
  const [store] = useState(() => createStageStore());
  const { demo, failed } = useTableStory(store);

  useEffect(() => {
    const previous = document.title;
    document.title = 'SyncSpace: shared documents that keep working offline';
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="ss-landing">
      <Header />
      <main id="main">
        <div className="ss-tabletop">
          {/* On a phone the table stays above the story it tells, and is gone before the demo, where
              the keyboard needs the room. Beside the text, it stays for both. */}
          <div className="ss-story">
            <section data-chapter="hero" aria-labelledby="hero-title" className="ss-hero">
              <Headline />
              <p className="ss-lede">
                SyncSpace is a shared document editor. Every device keeps its own copy of the page, so you can write with no connection.
                When it comes back, the copies merge.
              </p>
              <div className="ss-hero-actions">
                <ButtonLink to="/register" variant="primary">
                  Create an account
                </ButtonLink>
                <a href="#try" className="ss-text-link">
                  Try it without an account
                </a>
              </div>
            </section>

            <div className="ss-story-stage">
              <StageFrame store={store} label="Illustration: copies of one page on a light table">
                <StageCaption store={store} />
              </StageFrame>
            </div>

            <div className="ss-chapters">
              <Chapter id="together" title="See each other’s words as you type">
                <p>
                  Open a document together and each word shows on both screens as it is typed. If you both type at the same moment, the page
                  keeps both.
                </p>
              </Chapter>

              <Chapter id="offline" title="Lose the connection. Keep the sentence.">
                <p>
                  Your laptop saves every edit, so you can carry on writing. SyncSpace marks the paragraphs that have not reached the server
                  yet. Documents you have opened before stay editable, even after a reload.
                </p>
                <StatusSample state="held">
                  <strong>Saved on this device only</strong>
                </StatusSample>
              </Chapter>

              <Chapter id="stored" title="Your changes merge when you reconnect">
                <p>
                  The copies give each other what they missed. Your screen says “Stored on server” only once the server has written your
                  changes to its database, not when they were merely sent.
                </p>
                <StatusSample state="register">
                  <strong>Stored on server</strong>
                </StatusSample>
              </Chapter>

              <Chapter id="history" title="Go back to an earlier version">
                <p>
                  SyncSpace keeps versions as you work, and you can name the ones that matter. Look at one, then restore it. The text from
                  just before is kept too, so a restore can be undone.
                </p>
              </Chapter>
            </div>
          </div>

          <section id="try" data-chapter="try" aria-labelledby="try-title" className="ss-try">
            <h2 id="try-title" className="ss-h2">
              Now you try
            </h2>
            <p>Take your laptop offline, write in both places, then reconnect. It all happens in this page; nothing you type is sent anywhere.</p>
            <div className="ss-demo">
              {demo ? (
                <Suspense fallback={null}>
                  <ReplicaDemo network={demo} />
                </Suspense>
              ) : (
                failed && <p>The demo couldn’t be downloaded. Check your connection and reload the page.</p>
              )}
            </div>
          </section>
        </div>

        <DevicesSection />

        <section aria-labelledby="start-title" className="ss-start">
          <div className="ss-start-sheet">
            <h2 id="start-title" className="ss-h2">
              Start with one page
            </h2>
            <p>Create an account and name a workspace, the place for your documents. Then give each person you write with a link of their own.</p>
            <ButtonLink to="/register" variant="primary">
              Create an account
            </ButtonLink>
          </div>
        </section>
      </main>

      <footer className="ss-landing-footer">
        <Brand />
        <nav aria-label="Footer" className="ss-footer-links">
          <Link to="/signin">Sign in</Link>
          <a href={`${REPOSITORY}#readme`}>How it is built</a>
          <a href={REPOSITORY}>Source code</a>
        </nav>
        <div className="ss-footer-theme">
          <ThemeMenu side="top" align="end" />
        </div>
      </footer>
    </div>
  );
}
