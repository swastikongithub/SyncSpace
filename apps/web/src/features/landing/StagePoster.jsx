// The light table drawn in HTML: shown at once while the 3D scene loads, and kept as the stage
// whenever WebGPU and WebGL are unavailable, fail, or are turned off. The same pages, with the
// same words, seen from the same place and slipping aside in the same way, so nothing jumps when
// the 3D table takes over.
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { reducedMotion, gsap, useGSAP } from '../../ui/motion.js';
import { flatten, standFor, tableTransform, viewFor } from './camera.js';
import { MOVE, pose, SHEET_IDS, SHEET_SPECS } from './sheet-specs.js';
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

function PosterSheet({ id, page }) {
  const spec = SHEET_SPECS[id];
  return (
    <div className="ss-poster-sheet" style={{ background: spec.paper }}>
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

/** Where everything is when the stage says `state`: the view, and each sheet in it. */
function arrangement(state, narrow) {
  // The still has no earlier versions to make room for.
  const chapter = state.chapter === 'history' ? 'stored' : state.chapter;
  const place = (id) => pose(id, { slipped: state.pages[id].slipped, lifted: state.lifted && id === 'you', narrow, aside: false });
  return { view: viewFor({ ...state, chapter }, narrow), ...Object.fromEntries(SHEET_IDS.map((id) => [id, place(id)])) };
}

/** @param {boolean} props.covered  the 3D table is in front: keep up with it, unseen, without moving */
export function StagePoster({ store, narrow, covered }) {
  const state = useSyncExternalStore(store.subscribe, store.get, store.get);
  const table = useRef(null);
  const now = useRef(null); // the arrangement as drawn, on its way to the one wanted
  const [size, setSize] = useState(null);

  // Measured before the first paint, so the pages are in place from the start.
  useLayoutEffect(() => {
    const stage = table.current.parentElement;
    const measure = () => setSize({ width: stage.clientWidth, height: stage.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const wanted = arrangement(state, narrow);
  useGSAP(
    () => {
      if (!size?.width || !size.height) return;
      // Drawn at about the size it is seen, so the words are sharp.
      const unit = Math.round((size.width / wanted.view.width + size.height / wanted.view.height) / 2);
      table.current.style.setProperty('--w', `${unit}px`);
      const draw = () => {
        const { view, ...poses } = now.current;
        const eye = standFor(size, view);
        table.current.style.transform = tableTransform(size, view, unit);
        SHEET_IDS.forEach((id, index) => {
          const { x, z, scale } = flatten(poses[id], eye);
          table.current.children[index].style.transform = `translate(${x * unit}px, ${z * unit}px) rotate(${poses[id].turn}deg) scale(${scale})`;
        });
      };
      if (!now.current || covered || reducedMotion()) {
        if (now.current) gsap.killTweensOf(Object.values(now.current));
        now.current = structuredClone(wanted);
        draw();
        return;
      }
      const move = SHEET_IDS.some((id) => state.pages[id].slipped) || state.lifted ? MOVE.aside : MOVE.back;
      Object.entries(wanted).forEach(([part, to]) => gsap.to(now.current[part], { ...to, ...move, onUpdate: draw }));
      draw();
    },
    { dependencies: [JSON.stringify(wanted), size?.width, size?.height, covered] },
  );

  return (
    <div className="ss-poster" aria-hidden="true">
      <div ref={table} className="ss-poster-table">
        {SHEET_IDS.map((id) => (
          <PosterSheet key={id} id={id} page={state.pages[id]} />
        ))}
      </div>
    </div>
  );
}
