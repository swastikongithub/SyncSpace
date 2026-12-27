// Letting go of something held: it goes on at the hand's speed and settles with a little give.
import { gsap } from '../../ui/motion.js';

const SETTLED = 0.7; // seconds
const DECAY = 10; // with SWING: a spring half a second long that overshoots by about 1.5%
const SWING = 7.54;

const offsetAfter = (t, offset, speed) => Math.exp(-DECAY * t) * (offset * Math.cos(SWING * t) + ((speed + DECAY * offset) / SWING) * Math.sin(SWING * t));

/**
 * Springs `target`'s values to `to`, starting at `speed` (units a second, by key). Stopped, like any
 * other movement of `target`, by the next one.
 */
export function springTo(target, to, speed, onUpdate) {
  const from = { ...target };
  target.released = 0;
  return gsap.to(target, {
    released: SETTLED,
    duration: SETTLED,
    ease: 'none',
    onUpdate: () => {
      for (const key of Object.keys(to)) target[key] = to[key] + offsetAfter(target.released, from[key] - to[key], speed[key] ?? 0);
      onUpdate();
    },
    onComplete: () => {
      Object.assign(target, to);
      onUpdate();
    },
  });
}
