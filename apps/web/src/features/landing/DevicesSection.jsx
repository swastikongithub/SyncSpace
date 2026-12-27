// "The same page on a laptop and a phone": real screenshots of the app, and the place where a
// Spline scene of the same devices is shown when one has been published (VITE_SPLINE_SCENE_URL). Without a scene
// URL nothing from Spline is downloaded and the screenshots are the section. See
// docs/landing-page-design.md, "Spline".
import { Component, lazy, Suspense, useEffect, useRef, useState } from 'react';

// Replaced at build time (vite.config.js): with no scene configured, the Spline code is not built.
const SPLINE_SCENE_URL = import.meta.env.VITE_SPLINE_SCENE_URL;
const SplineDesk = SPLINE_SCENE_URL ? lazy(() => import('./SplineDesk.jsx')) : null;

class SceneBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error) {
    console.warn('The Spline scene could not be loaded; showing screenshots instead.', error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** One picture per theme; only the one on show is downloaded. */
function Shot({ name, ...image }) {
  return ['light', 'dark'].map((theme) => (
    <img key={theme} {...image} src={`/landing/${name}-${theme}.webp`} loading="lazy" decoding="async" className={`ss-shot-${theme}`} />
  ));
}

function Screenshots() {
  return (
    <div className="ss-shots">
      <div className="ss-shot-laptop">
        <Shot
          name="laptop"
          width="1440"
          height="900"
          alt="SyncSpace on a laptop: a document open for editing beside the list of documents and the Copies panel, which says the server has all your changes and who else is here."
        />
      </div>
      <div className="ss-shot-phone">
        <Shot name="phone" width="780" height="1688" alt="The same document on a phone that is offline. Its status says: Saved on this device only." />
      </div>
    </div>
  );
}

/** Mounts the Spline scene only when the section is about to be seen. */
function SplineSlot() {
  const ref = useRef(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting) && setNear(true), {
      rootMargin: '50% 0px',
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className="ss-devices-scene">
      {near ? (
        <SceneBoundary fallback={<Screenshots />}>
          <Suspense fallback={<Screenshots />}>
            <SplineDesk scene={SPLINE_SCENE_URL} />
          </Suspense>
        </SceneBoundary>
      ) : (
        <Screenshots />
      )}
    </div>
  );
}

const FACTS = [
  ['People', 'Make people owners, editors or viewers. Each gets a link that works once, for their email address.'],
  ['Writing', 'Headings, lists, checklists, quotes, code and links.'],
  ['Search', 'Finds words in every document you can open. Offline, it searches the titles kept on your device.'],
  ['Trash', 'A document in the trash can be restored until an owner deletes it for good.'],
  ['Shared computers', 'When you sign out, choose whether your copies stay on the device or are erased.'],
];

export function DevicesSection() {
  return (
    <section id="app" aria-labelledby="app-title" className="ss-app">
      <h2 id="app-title" className="ss-h2">
        The same page on a laptop and a phone
      </h2>
      <p className="ss-app-lede">SyncSpace runs in the browser, and can be installed. This phone has just lost its connection.</p>
      {SPLINE_SCENE_URL ? <SplineSlot /> : <Screenshots />}
      <dl className="ss-facts">
        {FACTS.map(([term, fact]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{fact}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
