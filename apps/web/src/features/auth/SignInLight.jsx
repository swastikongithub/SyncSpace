// The lamp under the sign-in page's glass: ShaderGradient's slow colour, drawn only while it
// moves. ShaderGradient has its own clock and canvas, which redraw for ever even when told to be
// still; so its animation is off, its canvas is replaced by one that draws on request, and GSAP
// moves the shader's time and asks for each frame. Decoration: hidden from assistive technology.
// Load it lazily (it brings three.js), and keep a CSS background behind it for when it can't run.
import { useGSAP } from '@gsap/react';
import { Canvas, useThree } from '@react-three/fiber';
import { ShaderGradient } from '@shadergradient/react';
import gsap from 'gsap';
import { useRef } from 'react';
import { ShaderChunk, WebGLRenderer } from 'three-webgl';

gsap.registerPlugin(useGSAP);

// Chunks ShaderGradient's shaders include that three.js has since removed. (Its own canvas does this.)
for (const name of ['uv2_pars_vertex', 'uv2_vertex', 'uv2_pars_fragment', 'encodings_fragment']) ShaderChunk[name] ??= '';

/** Seconds the light keeps moving after it appears, and after each change to `stir`. */
const SETTLE_S = 4.5;
/** How far the shader's time travels while it settles. */
const DRIFT = 5;

function Drift({ stir, still, colours }) {
  const scene = useThree((state) => state.scene);
  const advance = useThree((state) => state.advance);
  const size = useThree((state) => state.size);
  const time = useRef({ value: 8 });

  const draw = () => {
    scene.traverse((object) => {
      const uTime = object.material?.userData?.uTime;
      if (uTime) uTime.value = time.current.value;
    });
    advance(performance.now());
  };

  useGSAP(
    () => {
      if (still) return;
      // Restarting from wherever the light is: a change while it moves bends it, never jumps it.
      gsap.to(time.current, { value: `+=${DRIFT}`, duration: SETTLE_S, ease: 'power2.out', overwrite: true, onUpdate: draw });
    },
    { dependencies: [stir, still] },
  );

  // The first picture, and one more for each new size or palette, whether or not anything is
  // moving. On the next tick, because ShaderGradient aims its camera in an effect after this one.
  useGSAP(() => void gsap.delayedCall(0, draw), { dependencies: [size, ...colours] });

  return null;
}

/**
 * @param {{ colours: [string, string, string], stir?: unknown, still?: boolean }} props
 *   stir: the light moves again when this changes; still: reduced motion, one frame only
 */
export default function SignInLight({ colours, stir, still = false }) {
  const [color1, color2, color3] = colours;
  return (
    <Canvas
      aria-hidden="true"
      // ShaderGradient's camera would otherwise take drags and touches, and stop the page scrolling.
      style={{ pointerEvents: 'none' }}
      frameloop="never"
      dpr={1}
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
        color1={color1}
        color2={color2}
        color3={color3}
        brightness={1.1}
        uSpeed={0.2}
        uStrength={1.4}
        uDensity={1.1}
        cDistance={3.6}
        cAzimuthAngle={180}
        cPolarAngle={90}
      />
      <Drift stir={stir} still={still} colours={colours} />
    </Canvas>
  );
}
