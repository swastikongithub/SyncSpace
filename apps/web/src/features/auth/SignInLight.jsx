// The lamp under the sign-in page's glass: ShaderGradient's slow colour, drawn only while it
// moves. ShaderGradient has its own clock and canvas, which redraw for ever even when told to be
// still; so its animation is off, its canvas is replaced by one that draws on request, and GSAP
// moves the shader's time and asks for each frame. Decoration: hidden from assistive technology.
// Lamp.jsx loads it lazily (it brings three.js), over a CSS light that shows whenever it can't run.
import { Canvas, useThree } from '@react-three/fiber';
import { ShaderGradient } from '@shadergradient/react';
import { useEffect, useMemo, useRef } from 'react';
import { ShaderChunk, WebGLRenderer } from 'three-webgl';
import { gsap, useGSAP } from '../../ui/motion.js';

// Chunks ShaderGradient's shaders include that three.js has since removed. (Its own canvas does this.)
for (const name of ['uv2_pars_vertex', 'uv2_vertex', 'uv2_pars_fragment', 'encodings_fragment']) ShaderChunk[name] ??= '';

/** Seconds the light keeps moving after it appears, and after each change to `stir`. */
const SETTLE_S = 4.5;
/** How far the shader's time travels while it settles. */
const DRIFT = 5;

function Drift({ stir, colours }) {
  const scene = useThree((state) => state.scene);
  const advance = useThree((state) => state.advance);
  const canvas = useThree((state) => state.gl.domElement);
  const size = useThree((state) => state.size);
  const time = useRef({ value: 8 });
  const frames = useRef(0);

  const draw = () => {
    scene.traverse((object) => {
      const uTime = object.material?.userData?.uTime;
      if (uTime) uTime.value = time.current.value;
    });
    advance(performance.now());
    // Read by the end-to-end tests: a settled light draws nothing.
    frames.current += 1;
    canvas.setAttribute('data-frames', frames.current);
  };

  useGSAP(
    () => {
      // Restarting from wherever the light is: a change while it moves bends it, never jumps it.
      gsap.to(time.current, { value: `+=${DRIFT}`, duration: SETTLE_S, ease: 'power2.out', overwrite: true, onUpdate: draw });
    },
    { dependencies: [stir] },
  );

  // The first picture, and one more for each new size or palette, whether or not anything is
  // moving. On the next tick, because ShaderGradient aims its camera in an effect after this one.
  useGSAP(() => void gsap.delayedCall(0, draw), { dependencies: [size, colours] });
  // Up over the still light, once there is something to see.
  useGSAP(() => void gsap.fromTo(canvas, { opacity: 0 }, { opacity: 1, duration: 1, delay: 0.05, ease: 'none' }));

  return null;
}

/**
 * The three colours of auth.css, as ShaderGradient must be given them. Its shader goes past the
 * first two, by up to three times their difference from the third at the edges: given as they are,
 * a pale violet ends in black or in glare, and the words on the glass can't be read.
 */
function lampColours() {
  const style = getComputedStyle(document.querySelector('.ss-auth'));
  const [first, second, middle] = [1, 2, 3].map((n) => gsap.utils.splitColor(style.getPropertyValue(`--lamp-${n}`).trim()));
  const hex = (colour) => `#${colour.map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`;
  const near = (colour) => hex(colour.map((part, i) => middle[i] + (part - middle[i]) * 0.5));
  return [near(first), near(second), hex(middle)];
}

/**
 * @param {{ theme: string, stir?: unknown, onLost: () => void }} props
 *   theme: its colours are read from auth.css again when it changes
 *   stir: the light moves again when this changes; onLost: the graphics context is gone
 */
export default function SignInLight({ theme, stir, onLost }) {
  // The tokens have new values once the theme has changed.
  const colours = useMemo(() => theme && lampColours(), [theme]);
  const canvas = useRef(null);
  useEffect(() => {
    const element = canvas.current;
    element.addEventListener('webglcontextlost', onLost);
    return () => element.removeEventListener('webglcontextlost', onLost);
  }, [onLost]);

  return (
    <Canvas
      ref={canvas}
      aria-hidden="true"
      // ShaderGradient's camera would otherwise take drags and touches, and stop the page scrolling.
      style={{ pointerEvents: 'none' }}
      frameloop="never"
      // Soft colour with no edges: half the pixels each way look the same and cost a quarter.
      dpr={0.5}
      linear
      flat
      camera={{ fov: 45 }}
      gl={(defaults) => new WebGLRenderer({ ...defaults, antialias: false, powerPreference: 'low-power' })}
    >
      <ShaderGradient
        control="props"
        type="plane"
        animate="off"
        lightType="3d"
        grain="off"
        enableTransition={false}
        color1={colours[0]}
        color2={colours[1]}
        color3={colours[2]}
        brightness={1.25}
        uSpeed={0.2}
        uStrength={2.4}
        uDensity={1.5}
        rotationZ={235}
        cDistance={3}
        cAzimuthAngle={180}
        cPolarAngle={70}
      />
      <Drift stir={stir} colours={colours} />
    </Canvas>
  );
}
