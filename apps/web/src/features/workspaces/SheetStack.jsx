import { useRef } from 'react';
import { gsap, reducedMotion, TIME, useGSAP } from '../../ui/motion.js';

/**
 * A list as one stack of overlapping sheets, each lying a little over the one before.
 * `slipped` names the rows (by `id`) whose copy on this device holds changes the server lacks: they
 * slip out of line and uncover the server's copy, which stays where it was, and slide back once
 * everything is stored. A row says the same in words.
 */
export function SheetStack({ slipped = [], children, ...props }) {
  const list = useRef(null);
  const out = useRef(null); // the rows that are out of line; null before the first drawing
  const key = slipped.join(' ');
  useGSAP(
    () => {
      const before = out.current ?? new Set();
      const now = new Set(key ? key.split(' ') : []);
      for (const id of new Set([...before, ...now])) {
        if (before.has(id) === now.has(id)) continue;
        const sheet = list.current.querySelector(`[data-sheet="${id}"]`);
        const still = !out.current || reducedMotion();
        if (sheet) gsap.to(sheet, { x: now.has(id) ? 10 : 0, y: now.has(id) ? -4 : 0, duration: still ? 0 : TIME.register });
      }
      out.current = now;
    },
    { dependencies: [key] },
  );
  return (
    <ul ref={list} {...props}>
      {children}
    </ul>
  );
}

// Every sheet has an edge, and throws a little shade up onto the one it lies on.
const LIES = 'shadow-[0_0_0_1px_color-mix(in_srgb,var(--ink)_11%,transparent),0_-6px_8px_-6px_rgb(var(--scrim-ink)/0.3)]';
// For sheets that open when pressed.
const TOUCHED = 'group-hover:bg-[color-mix(in_oklab,var(--carbon-wash)_40%,var(--sheet))] active:bg-carbon-wash';

const SURFACE = {
  still: `bg-sheet ${LIES}`,
  lying: `bg-sheet ${LIES} ${TOUCHED}`,
  // Violet, like all ink that exists only on this device.
  slipped: `bg-sheet shadow-[0_0_0_1px_var(--carbon)] ${TOUCHED}`,
  // Not on this device while the server is out of reach: the sheet's place, without the sheet.
  absent: `bg-desk ${LIES} group-hover:bg-desk-raised active:bg-desk-raised`,
};

/** One sheet. Whatever it says, it is as tall as the others, so its place can be kept while it loads. */
export function Sheet({ id, state = 'lying', children, className = '', ...props }) {
  return (
    <li className={`group relative -mt-1 rounded-t-sheet first:mt-0 last:rounded-b-sheet has-[:focus-visible]:z-10 ${state === 'slipped' ? 'z-10 bg-desk-raised shadow-[0_0_0_1px_var(--rule-strong)]' : ''}`} {...props}>
      <div data-sheet={id} className={`relative rounded-t-sheet pb-4.5 pt-3.5 group-last:rounded-b-sheet ${SURFACE[state]} ${className}`}>
        {children}
      </div>
    </li>
  );
}

/** Makes a row's one link cover its whole sheet, focus ring included. */
export const COVERING_LINK = 'outline-none after:absolute after:inset-0 after:rounded-sheet focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-carbon';
