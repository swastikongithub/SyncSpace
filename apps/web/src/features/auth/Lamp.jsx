// The lamp under the table's glass. A still light, painted by auth.css, is there from the first
// paint; on a large screen the moving one (ShaderGradient, SignInLight.jsx) is fetched once the page
// has loaded and the browser is idle, and fades in over it. Phones, reduced motion, data saver, no
// graphics chip, a failed download and a lost graphics context all keep the still one.
import { Component, lazy, Suspense, useEffect, useState } from 'react';
import { useTheme } from '../../app/theme.js';

const SignInLight = lazy(() => import('./SignInLight.jsx'));

const ROOM = '(min-width: 64rem)';
const RESTRAINT = ['(prefers-reduced-motion: reduce)', '(prefers-reduced-data: reduce)'];

const PROCESSOR = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/** A graphics chip that works. Drawn by the processor instead, the light would slow down typing. */
function hasGraphicsChip() {
  // Chrome hands out its software drawing even when asked not to, so its name is read as well.
  const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  const named = gl.getExtension('WEBGL_debug_renderer_info');
  const drawnBy = gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return !PROCESSOR.test(drawnBy);
}

/** True while this screen and this person's settings suit a moving light. */
function useWanted() {
  const [wanted, setWanted] = useState(false);
  useEffect(() => {
    const [room, ...restraint] = [ROOM, ...RESTRAINT].map((query) => window.matchMedia(query));
    const check = () => setWanted(room.matches && !navigator.connection?.saveData && !restraint.some((query) => query.matches));
    const queries = [room, ...restraint];
    // Never in the way of the form: after everything else has loaded, when there is nothing to do.
    let idle = 0;
    const whenIdle = () => (idle = window.requestIdleCallback ? requestIdleCallback(check) : setTimeout(check, 300));
    if (document.readyState === 'complete') whenIdle();
    else window.addEventListener('load', whenIdle, { once: true });
    queries.forEach((query) => query.addEventListener('change', check));
    return () => {
      window.removeEventListener('load', whenIdle);
      window.cancelIdleCallback?.(idle);
      clearTimeout(idle);
      queries.forEach((query) => query.removeEventListener('change', check));
    };
  }, []);
  return wanted;
}

class KeepStill extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function MovingLight({ stir }) {
  const { theme } = useTheme();
  const [works, setWorks] = useState(hasGraphicsChip);
  if (!works) return null;
  return <SignInLight theme={theme} stir={stir} onLost={() => setWorks(false)} />;
}

export function Lamp({ stir }) {
  const wanted = useWanted();
  return (
    <div className="ss-lamp" aria-hidden="true">
      {wanted && (
        <KeepStill>
          <Suspense fallback={null}>
            <MovingLight stir={stir} />
          </Suspense>
        </KeepStill>
      )}
    </div>
  );
}
