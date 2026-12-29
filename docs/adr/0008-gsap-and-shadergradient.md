# ADR 0008: GSAP for motion, ShaderGradient for the sign-in light

- Status: accepted
- Date: 2026-12-27
- Amends: [ADR 0005](0005-advanced-graphics.md), for the sign-in pages

## Context

The owner chose GSAP for all motion and ShaderGradient for slow colour on one surface: the light under the sign-in page's glass. Both must work under the existing Content-Security-Policy, fetch nothing from other sites, and cost the editor nothing.

ShaderGradient 2.4.25, tested with three r186, React 19.3 and React Three Fiber 9.8.1:

- Its `env` light mode downloads `.hdr` files from `ruucm.github.io`. Its `3d` mode downloads nothing.
- It redraws about 35 times a second for as long as it is on the page, even with `animate="off"`.
- It needs three's classic WebGL renderer. The build pointed every `three` import at the WebGPU build.
- Its camera takes drags and touches, which stops the page scrolling.

## Decision

- `SignInLight.jsx` uses ShaderGradient's gradient but not its canvas. The canvas draws only on request; GSAP moves the shader's time and asks for each frame. The light settles within 4.5 seconds of appearing or being stirred, then draws nothing. With reduced motion it isn't fetched. Only the `3d` light mode is allowed.
- `three-for-r3f.js`, which `three` resolves to, names just the classes React Three Fiber and ShaderGradient use, all shared by three's two builds. The sign-in light imports the classic renderer as `three-webgl`.
- The light is on `/signin`, `/register` and `/invite` (`Lamp.jsx`), fetched when the page is idle.
- The shader goes beyond its first two colours, by up to three times their difference from the third. `lampColours()` softens them, or the light ends in black or glare and the words on the glass can't be read.
- The light is a lazy chunk in `assets/3d/`, outside the service worker's precache. Offline, and on small screens, the page keeps its CSS background.
- New motion is written with GSAP and `useGSAP`. All of the interface's own motion now uses it.

## Consequences

- The app's downloads are unchanged (gzip): main script 169.9 KB, editor 148.2 KB. The landing page's 3D file went from 358.8 KB to 348.8 KB.
- The sign-in light costs 73 KB, plus a 207 KB chunk of three and React Three Fiber that it shares with the landing page.
- A class missing from `three-for-r3f.js` fails the build when imported by name, but only fails in the browser when read as `THREE.Name`. After upgrading three, React Three Fiber or ShaderGradient, open both 3D surfaces.
- Tested in Chromium only, with software rendering.
