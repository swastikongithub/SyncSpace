// The same page on Ana's laptop and phone, with the server between them. Sliding the phone out of
// line cuts it off, and sliding it back reconnects it; the button does the same. Drawn in HTML from
// the start, and in 3D (three/devices.js) once that has loaded.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { currentTheme, onThemeChange } from '../../app/theme.js';
import { Button } from '../../ui/Button.jsx';
import { gsap, reducedMotion, useGSAP } from '../../ui/motion.js';
import { DeviceDrawing } from './DeviceDrawing.jsx';
import { describe, WIDEST_ACTION } from './device-scene.js';
import { DeviceView } from './device-view.js';
import { initialTier } from './tier.js';

const FLICK = 1.6; // ways a second: a drag this fast moves the phone on, however short it was

const phones = window.matchMedia('(max-width: 47.99rem)');
const onWidth = (changed) => {
  phones.addEventListener('change', changed);
  return () => phones.removeEventListener('change', changed);
};

/** A phone's screen has its own arrangement, so the scene starts afresh when a turn of it crosses over. */
export function DeviceStage() {
  const narrow = useSyncExternalStore(onWidth, () => phones.matches);
  return <Stage key={narrow} narrow={narrow} />;
}

function Stage({ narrow }) {
  const stage = useRef(null);
  const host = useRef(null);
  const main = useRef(null);
  const [view] = useState(() => new DeviceView(narrow));
  const theme = useSyncExternalStore(onThemeChange, currentTheme);
  const [state, setState] = useState({ online: false, line: 'phone' });
  const [unit, setUnit] = useState(0);
  const [near, setNear] = useState(false);
  const [tier] = useState(initialTier);
  const [three, setThree] = useState(tier.tier === '3d' ? 'loading' : 'none'); // then 'webgpu', 'webgl2' or 'none'
  const [covered, setCovered] = useState(false);

  // In place before the first paint, then again whenever the stage changes size or comes into view.
  useLayoutEffect(() => {
    const element = stage.current;
    const measure = () => setUnit(view.measure(element));
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(element);
    const watch = (margin, then) => {
      const observer = new IntersectionObserver((entries) => then(entries.at(-1).isIntersecting), { rootMargin: margin });
      observer.observe(element);
      return observer;
    };
    const watchers = [
      watch('0px', (inView) => view.setInView(inView)),
      watch('75% 0px', (close) => close && setNear(true)),
    ];
    return () => {
      [resized, ...watchers].forEach((observer) => observer.disconnect());
      view.stop();
    };
  }, [view]);
  // React has just put new parts, sizes or pictures on the page.
  useLayoutEffect(() => {
    view.setCovered(covered);
  }, [view, unit, near, theme, covered]);

  // The 3D scene, once the stage is nearly in view and the browser has a moment.
  const loading = three === 'loading';
  useEffect(() => {
    if (!near || !loading) return undefined;
    let stopped = false;
    const begin = async () => {
      let devices;
      try {
        const { createDevices } = await import('./three/devices.js');
        devices = await createDevices(host.current, { narrow, forceWebGL: tier.forceWebGL, onLost: () => setThree('none') });
        await devices.prepare(currentTheme());
        if (stopped) throw new Error('The visitor has left');
        view.use(devices);
        setThree(devices.backend);
      } catch (error) {
        devices?.dispose();
        if (stopped) return;
        console.warn('The devices are drawn without 3D.', error);
        setThree('none');
      }
    };
    const idle = 'requestIdleCallback' in window;
    const waiting = idle ? window.requestIdleCallback(begin, { timeout: 900 }) : window.setTimeout(begin, 200);
    return () => {
      stopped = true;
      if (idle) window.cancelIdleCallback(waiting);
      else window.clearTimeout(waiting);
    };
  }, [near, loading, narrow, tier, view]);
  const drawn = three === 'webgpu' || three === 'webgl2';
  useEffect(() => (drawn ? () => view.use(null) : undefined), [drawn, view]);
  // Also as soon as it is there, in case the theme changed while it was loading.
  useEffect(() => {
    if (drawn) view.three.setTheme(theme).then(view.changed, () => setThree('none'));
  }, [theme, drawn, view]);

  // Both drawings show the same thing in the same places, so the 3D one only has to fade in.
  useGSAP(
    () => {
      if (drawn) gsap.fromTo(host.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: 'none', onComplete: () => setCovered(true) });
      else setCovered(false);
    },
    { dependencies: [drawn] },
  );

  /** @param {boolean} held  the phone is being put in its place by hand */
  const setOnline = (online, held = false) => {
    const cutOff = !online && state.line !== 'stored' && view.motion.passed();
    const next = { online, line: cutOff ? 'server' : state.line };
    setState(next);
    view.motion.follow(next, { held, onStored: () => setState((now) => ({ ...now, line: 'stored' })) });
  };
  const again = () => {
    const start = { online: false, line: 'phone' };
    setState(start);
    view.motion.follow(start, {});
    main.current.focus(); // this button is about to go
  };

  // The phone under a finger or a mouse moves along its own way out of line, one to one.
  const grip = useRef(null);
  const fromMiddle = (event) => {
    const box = stage.current.getBoundingClientRect();
    return [event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2];
  };
  const onPhone = (event) => {
    const { middle, half } = view.phone();
    return fromMiddle(event).every((n, axis) => Math.abs(n - middle[axis]) < half[axis]);
  };
  const take = (event) => {
    if (grip.current || event.button !== 0 || !onPhone(event)) return;
    view.motion.hold();
    view.holdStill();
    const { slip } = view.motion.now();
    grip.current = { id: event.pointerId, from: fromMiddle(event), way: view.phone().way, start: slip, slip, time: event.timeStamp, speed: 0, moved: false };
    stage.current.setPointerCapture(event.pointerId);
    stage.current.dataset.phone = 'held';
  };
  const move = (event) => {
    const hand = grip.current;
    if (!hand) {
      if (event.pointerType !== 'touch') stage.current.dataset.phone = onPhone(event) ? 'over' : '';
      return;
    }
    if (hand.id !== event.pointerId) return;
    const [x, y] = fromMiddle(event).map((n, axis) => n - hand.from[axis]);
    const [wx, wy] = hand.way;
    const reached = hand.start + (x * wx + y * wy) / (wx * wx + wy * wy);
    // Past either end it follows more and more slowly.
    const end = Math.min(1, Math.max(0, reached));
    const slip = end + (reached - end) * 0.2;
    hand.speed += ((slip - hand.slip) / (Math.max(1, event.timeStamp - hand.time) / 1000) - hand.speed) * 0.4;
    Object.assign(hand, { slip, time: event.timeStamp, moved: hand.moved || Math.hypot(x, y) > 4 });
    view.motion.place(slip);
  };
  const letGo = (event) => {
    const hand = grip.current;
    if (hand?.id !== event.pointerId) return;
    grip.current = null;
    stage.current.dataset.phone = '';
    const meant = hand.moved && event.type === 'pointerup';
    const speed = meant && event.timeStamp - hand.time < 80 ? gsap.utils.clamp(-8, 8, hand.speed) : 0;
    let out = !state.online;
    if (meant) out = Math.abs(speed) > FLICK ? speed > 0 : hand.slip > 0.5;
    view.motion.release(out, speed);
    if (out === state.online) setOnline(!out, true);
  };

  // With a mouse the view leans a little, which shows that the devices stand in a space.
  const lean = (event) => {
    if (event.pointerType === 'touch' || !view.three || grip.current || reducedMotion()) return;
    const [x, y] = event.type === 'pointerleave' ? [0, 0] : fromMiddle(event);
    view.leanTo((x / view.size.width) * 2, (y / view.size.height) * -2);
  };

  const { action, status } = describe(state);
  return (
    <div className="ss-devices">
      <div className="ss-device-controls">
        <Button ref={main} variant="outline" onClick={() => setOnline(!state.online)}>
          <span className="ss-device-action" data-widest={WIDEST_ACTION}>
            {action}
          </span>
        </Button>
        {state.line === 'stored' && (
          <Button variant="quiet" onClick={again}>
            Start again
          </Button>
        )}
        <p role="status">{status}</p>
      </div>
      <div
        ref={stage}
        className="ss-device-stage"
        role="img"
        aria-label="SyncSpace on a laptop and a phone, with the server between them"
        data-renderer={three === 'none' ? 'html' : three}
        onPointerDown={take}
        onPointerMove={(event) => {
          move(event);
          lean(event);
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onPointerLeave={lean}
      >
        <div className={`ss-device-drawing ${covered ? 'is-covered' : ''}`}>
          <DeviceDrawing unit={unit} theme={theme} narrow={narrow} all={near} />
        </div>
        <div ref={host} className="ss-device-canvas" />
      </div>
    </div>
  );
}
