// The light table drawn in HTML: shown at once while the 3D scene loads, and kept as the stage
// whenever WebGPU and WebGL are unavailable, fail, or are turned off. The same pages, with the
// same words, slipping aside in the same way.
import { useRef, useSyncExternalStore } from 'react';
import { reducedMotion, gsap, useGSAP } from '../../ui/motion.js';
import { PAPER, pose, SHEET_IDS, SHEET_SPECS } from './sheet-specs.js';
import { PAGE, splitRuns } from './text-layout.js';

function Words({ page, wet }) {
  let start = 0;
  return page.text.split('\n').map((paragraph) => {
    const from = start;
    start += paragraph.length + 1;
    const waiting = page.unsent.some(([a, b]) => a < from + paragraph.length && b > from);
    return (
      <p key={from} className={waiting ? 'is-waiting' : undefined} style={{ '--wet': wet }}>
        {splitRuns(from, from + paragraph.length, page.unsent).map((run) => (
          <span key={run.start} style={run.marked ? { color: wet } : undefined}>
            {page.text.slice(run.start, run.end)}
          </span>
        ))}
      </p>
    );
  });
}

function PosterSheet({ id, page, place }) {
  const ref = useRef(null);
  const placed = useRef(false);
  const { x, z, turn } = place;
  useGSAP(
    () => {
      const still = !placed.current || reducedMotion();
      placed.current = true;
      gsap.to(ref.current, { xPercent: x * 100, yPercent: (z / PAPER.height) * 100, rotation: turn, duration: still ? 0 : 0.75 });
    },
    { dependencies: [x, z, turn] },
  );
  const spec = SHEET_SPECS[id];
  return (
    <div ref={ref} className="ss-poster-sheet" style={{ background: spec.paper }}>
      <span className="ss-poster-tab" style={{ background: spec.tabPaper, left: `${(spec.tabAt + 0.5 - spec.tabWidth / 2) * 100}%`, width: `${spec.tabWidth * 100}%` }}>
        {spec.name}
      </span>
      <div className="ss-poster-words">
        <p className="ss-poster-title">{PAGE.title}</p>
        <Words page={page} wet={spec.wet} />
      </div>
    </div>
  );
}

export function StagePoster({ store, narrow }) {
  const state = useSyncExternalStore(store.subscribe, store.get, store.get);
  const apart = SHEET_IDS.filter((id) => state.pages[id].slipped);
  const table = useRef(null);
  // Steps back when a copy slides aside, so both pages fit.
  useGSAP(
    () => {
      const back = apart.length > 0 && !narrow;
      // Towards the side nothing slid to, so the pair stays in the middle.
      const aside = back ? (apart.includes('you') ? -18 : 0) + (apart.includes('ana') ? 18 : 0) : 0;
      gsap.to(table.current, { scale: back ? 0.72 : 1, xPercent: aside, duration: reducedMotion() ? 0 : 0.75 });
    },
    { dependencies: [apart.join(), narrow] },
  );
  return (
    <div className="ss-poster" aria-hidden="true">
      <div ref={table} className="ss-poster-table">
        {SHEET_IDS.map((id) => (
          <PosterSheet
            key={id}
            id={id}
            page={state.pages[id]}
            place={pose(id, { slipped: state.pages[id].slipped, lifted: state.lifted && id === 'you', narrow, aside: false })}
          />
        ))}
      </div>
    </div>
  );
}
