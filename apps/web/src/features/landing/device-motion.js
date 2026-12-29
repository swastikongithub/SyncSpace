// Moves the device scene's numbers (device-scene.js). The phone's place and what the screens say are
// moved separately, because a hand can take the phone at any moment without stopping the words.
import { gsap, reducedMotion } from '../../ui/motion.js';
import { OPENING } from './device-scene.js';
import { springTo } from './spring.js';

const STORED = 1.6; // seconds from reconnecting until the server has stored the line

/** @param {{ changed: () => void }} options  changed: called whenever a number has moved */
export function createDeviceMotion({ changed }) {
  const { slip, ...rest } = OPENING;
  const phone = { slip };
  const shown = rest;
  let sending = null;

  return {
    now: () => ({ ...shown, slip: phone.slip }),
    /** Whether a line on its way has reached the server. Until then, cutting the phone off stops it. */
    passed: () => shown.words >= 1,

    /**
     * Shows a new state, from wherever the last one had got to.
     * @param {Parameters<typeof import('./device-scene.js').describe>[0]} state
     * @param {{ held?: boolean, onStored?: () => void }} options  held: the phone is being put in
     *   its place by hand; onStored: called when the server has stored a line that had to be sent
     */
    follow({ online, line }, { held = false, onStored }) {
      sending?.kill();
      gsap.killTweensOf(shown);
      const unsent = line !== 'stored';
      // Only a line the server lacks has to be carried there; otherwise it just confirms it.
      const carry = online && line === 'phone' && !reducedMotion();
      const screens = { waiting: unsent && !online ? 1 : 0, stored: online ? 1 : 0, offline: !online && !unsent ? 1 : 0 };
      if (carry) {
        // The server passes the words on, and says when it has stored them. Only then are they no
        // longer waiting, and the phone goes back into line.
        shown.words = 0;
        sending = gsap
          .timeline({ defaults: { duration: 0.2, ease: 'none', overwrite: false }, onUpdate: changed })
          .to(shown, { waiting: 1, stored: 0, offline: 0, arrived: 0 }, 0) // if it was started again just now
          .to(shown, { paper: 1, duration: 0.12 }, 0)
          .to(shown, { words: 1, duration: 0.6, ease: 'power2.inOut' }, 0.05)
          .to(shown, { carrying: 1 }, 0.5)
          .to(shown, { words: 2, duration: 0.6, ease: 'power2.inOut' }, 0.95)
          .to(shown, { arrived: 1 }, 1.4)
          .to(shown, { paper: 0 }, 1.5)
          .to(shown, { ...screens, carrying: 0 }, STORED)
          .call(onStored, null, STORED);
      } else {
        gsap.to(shown, { ...screens, arrived: line === 'phone' && !online ? 0 : 1, carrying: 0, paper: 0, duration: 0.2, ease: 'none', onUpdate: changed });
        if (online && unsent) onStored();
      }
      if (held) return;
      const move = online ? { slip: 0, delay: carry ? STORED : 0 } : { slip: 1 };
      // A return that has to wait leaves the phone to finish what it is doing.
      gsap.to(phone, { ...move, duration: reducedMotion() ? 0 : 0.5, overwrite: !carry, onUpdate: changed });
    },

    /** The phone in the hand: it stops where it is, and then goes where it is taken. */
    hold: () => gsap.killTweensOf(phone),
    place(to) {
      phone.slip = to;
      changed();
    },
    /** Let go, in or out of line, at the speed (ways a second) it left the hand. */
    release(out, speed) {
      if (reducedMotion()) gsap.to(phone, { slip: out ? 1 : 0, duration: 0, onUpdate: changed });
      else springTo(phone, { slip: out ? 1 : 0 }, { slip: speed }, changed);
    },

    stop() {
      sending?.kill();
      gsap.killTweensOf([phone, shown]);
    },
  };
}
