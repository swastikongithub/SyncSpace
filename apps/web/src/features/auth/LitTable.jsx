// The lit table the sign-in pages lie on: the lamp under its glass, and two copies of one page, the
// server's and this device's. Signed out, this device's copy lies out of line; it comes part of the
// way in as the form is filled, and into line when the server says yes. The pictures are decoration;
// the caption says in words what they show.
import { useRef, useSyncExternalStore } from 'react';
import { gsap, reducedMotion, TIME, useGSAP } from '../../ui/motion.js';
import { RegistrationMark } from '../../ui/RegistrationMark.jsx';
import { Lamp } from './Lamp.jsx';
import { describeTable, restingPose } from './registration.js';

/** Seconds for a copy to come part of the way in: larger and slower than the app's small marks. */
const DRIFT_S = 0.6;

const MARKS = { idle: 'held', busy: 'sending', success: 'register', error: 'held' };

/** The page on the table. The same one the landing page shows, or the workspace someone is invited to. */
function Page({ mode, title, name }) {
  if (mode === 'invite') return <p className="ss-page-title">{title}</p>;
  return (
    <>
      <p className="ss-page-title">
        Lab notes, week 6
        {mode === 'register' && (
          <span className="ss-page-caret">
            <span>{name.trim() || 'Your name'}</span>
          </span>
        )}
      </p>
      <p>Lab meeting moved to Thursday. Bring the results.</p>
      <p>Room 214 is booked from two.</p>
    </>
  );
}

export function LitTable({ stage }) {
  const state = useSyncExternalStore(stage.subscribe, stage.get);
  const { mode, phase, progress, jolts, name, title, from } = state;
  const words = describeTable(state);
  const copy = useRef(null);
  const shown = useRef(null); // the jolts already played, once the copy has been placed

  useGSAP(
    () => {
      const pose = restingPose({ phase, progress });
      const jolted = shown.current !== null && shown.current !== jolts;
      const still = shown.current === null || reducedMotion();
      shown.current = jolts;
      const settle = { ...pose, duration: still ? 0 : phase === 'success' ? TIME.register : DRIFT_S };
      if (jolted && !still) {
        // Out past where it rests, then back: from wherever it is now.
        gsap.killTweensOf(copy.current);
        gsap.timeline({ defaults: { overwrite: 'auto' } })
          .to(copy.current, { xPercent: pose.xPercent * 1.5, yPercent: pose.yPercent * 1.5, rotation: pose.rotation * 1.5, duration: 0.12 })
          .to(copy.current, { ...settle, duration: TIME.register });
      } else {
        gsap.to(copy.current, settle);
      }
    },
    { dependencies: [phase, progress, jolts] },
  );

  return (
    <figure className="ss-table" data-phase={phase} data-mode={mode}>
      {/* Not for each field finished: nothing heavy is drawn while someone types. */}
      <Lamp stir={`${mode} ${phase}`} />
      <div className="ss-table-plane" aria-hidden="true">
        <div className="ss-table-page ss-table-page--server">
          <span className="ss-table-tab">{mode === 'invite' && from ? from : 'Server'}</span>
        </div>
        <div ref={copy} className="ss-table-page ss-table-page--mine">
          <span className="ss-table-tab">{mode === 'invite' ? 'You' : 'This device'}</span>
          <Page mode={mode} title={title} name={name} />
        </div>
      </div>
      {words && (
        <figcaption className="ss-table-state">
          <RegistrationMark state={MARKS[phase]} size={18} />
          {words}
        </figcaption>
      )}
    </figure>
  );
}
