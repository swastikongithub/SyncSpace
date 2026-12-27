// The interface's shared motion, in GSAP. Few things move, briefly, and every movement starts
// from wherever the last one left off. Anything opened from the keyboard appears at once.
// See docs/design.md, "Motion and reduced motion".
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { useRef } from 'react';

gsap.registerPlugin(useGSAP);
gsap.defaults({ ease: 'power3.out', overwrite: true });

/** Seconds. Leaving is quicker than arriving. */
export const TIME = { leave: 0.1, menu: 0.14, panel: 0.2, register: 0.24 };

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let lastInput = 'pointer';
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', () => (lastInput = 'keyboard'), { capture: true, passive: true });
  window.addEventListener('pointerdown', () => (lastInput = 'pointer'), { capture: true, passive: true });
}
/** True while the keyboard is what the person last used. What it opens appears at once. */
export const byKeyboard = () => lastInput === 'keyboard';

/**
 * Puts a copy (x, y) out of line with the others, or back in it. It carries `data-out` from leaving
 * the line until it lies in it again, so whatever marks it as out, its violet and the copy it
 * uncovers, lasts exactly as long as it is.
 */
export function placeCopy(copy, x, y, still = false) {
  const out = x !== 0 || y !== 0;
  if (out) copy.dataset.out = '';
  const duration = still || reducedMotion() ? 0 : TIME.register;
  gsap.to(copy, { x, y, duration, onComplete: () => !out && copy.removeAttribute('data-out') });
}

/**
 * A copy's plate or sheet: slides out of line with the others by (x, y) and back. Put the ref on
 * the element. This is the one movement that happens without anyone pressing anything.
 */
export function useRegister(x, y) {
  const ref = useRef(null);
  const placed = useRef(false);
  useGSAP(
    () => {
      placeCopy(ref.current, x, y, !placed.current);
      placed.current = true;
    },
    { dependencies: [x, y] },
  );
  return ref;
}

export { gsap, useGSAP };
