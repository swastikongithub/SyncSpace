// Node materials for the light table, written in TSL so the same source compiles to WGSL on the
// WebGPU backend and to GLSL on the WebGL 2 fallback.
import { abs, clamp, float, Fn, fract, fwidth, length, max, min, mix, normalGeometry, positionGeometry, positionLocal, select, smoothstep, step, texture, uniform, uniformArray, vec2, vec3 } from 'three/tsl';
import { AddEquation, Color, CustomBlending, DoubleSide, DstColorFactor, MeshBasicNodeMaterial, OneFactor, Vector4, ZeroFactor } from 'three/webgpu';
import { INK, PAPER, SHEET_SPECS } from '../sheet-specs.js';

/** Multiply blending: the destination is darkened by the material's colour, alpha untouched. */
function multiply(material) {
  material.transparent = true;
  material.depthWrite = false;
  material.blending = CustomBlending;
  material.blendEquation = AddEquation;
  material.blendSrc = DstColorFactor;
  material.blendDst = ZeroFactor;
  material.blendSrcAlpha = ZeroFactor;
  material.blendDstAlpha = OneFactor;
  return material;
}

/** Signed distance to a rounded rectangle centred at the origin. */
const roundedBox = Fn(([p, half, radius]) => {
  const q = abs(p).sub(half).add(radius);
  return length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(radius);
});

/** 1 inside a shape, 0 outside, a pixel wide in between. */
const inside = (sd) => smoothstep(fwidth(sd), fwidth(sd).negate(), sd);

const HALF = [PAPER.width / 2, PAPER.height / 2];

/** A sheet of paper with its owner's tab and the page its texture holds (see page-texture.js). */
export function createSheetMaterial(spec, map) {
  const u = {
    paper: uniform(new Color(spec.paper)),
    tabPaper: uniform(new Color(spec.tabPaper ?? spec.paper)),
    ink: uniform(new Color(INK)),
    wetInk: uniform(new Color(spec.wet ?? INK)),
    arrivingInk: uniform(new Color(INK)),
    wetness: uniform(1),
    arrived: uniform(1),
    visible: uniform(1),
    curl: uniform(0),
    light: uniform(1), // how brightly the paper is lit: less in the dark theme
    carrying: uniform(0), // the server's tab while it holds words it has not stored yet
    carriedInk: uniform(new Color(SHEET_SPECS.you.wet)),
    carets: uniformArray([new Vector4(0, 0, 0, 0), new Vector4(0, 0, 0, 0)]), // you, Ana: x, y, half height, shown
    caretInk: uniformArray([new Color(SHEET_SPECS.you.wet), new Color(SHEET_SPECS.ana.wet)]),
  };

  const material = new MeshBasicNodeMaterial({ side: DoubleSide, transparent: true, depthWrite: false });

  // A lifted sheet curls a little at its far edge, the way paper does when picked up.
  material.positionNode = Fn(() => {
    const p = positionLocal.toVar();
    const along = clamp(p.y.div(HALF[1]).mul(0.5).add(0.5), 0, 1);
    p.z.addAssign(u.curl.mul(along.mul(along)).mul(0.09));
    return p;
  })();

  const p = positionGeometry.xy;
  const sheetEdge = roundedBox(p, vec2(...HALF), float(0.008));
  const tabEdge = spec.name
    ? roundedBox(p.sub(vec2(spec.tabAt, HALF[1] + PAPER.tab / 2 - 0.01)), vec2(spec.tabWidth / 2, PAPER.tab / 2 + 0.01), float(0.014))
    : float(1);

  material.colorNode = Fn(() => {
    const at = vec2(p.x.add(HALF[0]).div(PAPER.width), p.y.add(HALF[1]).div(PAPER.height + PAPER.tab));
    const print = texture(map, at).toVar();
    const share = (channel) => clamp(channel.div(max(print.r, 0.001)), 0, 1);
    const arriving = share(print.b);

    const ink = mix(u.ink, u.wetInk, share(print.g).mul(u.wetness)).toVar();
    ink.assign(mix(ink, mix(u.arrivingInk, u.ink, u.arrived), arriving));
    const amount = print.r.mul(mix(1, u.arrived, arriving)).toVar();

    const onTab = step(HALF[1], p.y);
    const tab = mix(u.tabPaper, u.carriedInk, u.carrying.mul(0.45));
    const colour = mix(u.paper, tab, onTab).toVar();
    colour.assign(mix(colour, ink, amount));

    // Registration targets at the middle of three margins: a ring and a cross, printed on every
    // copy in the same place.
    for (const [x, y] of [
      [0, -0.66],
      [-0.462, 0],
      [0.462, 0],
    ]) {
      const t = p.sub(vec2(x, y));
      const ring = abs(length(t).sub(0.011));
      const cross = min(max(abs(t.x), abs(t.y).sub(0.021)), max(abs(t.y), abs(t.x).sub(0.021)));
      colour.assign(mix(colour, u.ink, inside(min(ring, cross).sub(0.0011)).mul(0.55)));
    }

    // Each person's caret, in their colour.
    for (let index = 0; index < 2; index += 1) {
      const caret = u.carets.element(index);
      const t = p.sub(caret.xy);
      const sd = max(abs(t.x).sub(0.0024), abs(t.y).sub(caret.z));
      colour.assign(mix(colour, u.caretInk.element(index), inside(sd).mul(caret.w)));
    }

    // A thin darker edge, so a sheet shows against another just like it.
    const edge = min(sheetEdge, tabEdge);
    return mix(colour, u.ink, smoothstep(-0.0035, 0, edge).mul(0.22)).mul(u.light);
  })();
  material.opacityNode = inside(min(sheetEdge, tabEdge)).mul(u.visible);

  return { material, uniforms: u };
}

/**
 * The light pad: a slab whose top is backlit glass (an even glow, a faint cutting grid, a thin
 * bezel) and whose edges are brushed aluminium, shaded by a fixed room light.
 * Geometry: a rounded rectangle extruded along +z (see sheets.js), so the top face has normal +z.
 */
export function createPadMaterial({ size }) {
  const u = {
    glow: uniform(new Color('#fcfbff')),
    grid: uniform(new Color('#dcd8ea')),
    bezel: uniform(new Color('#cfccd9')),
    metal: uniform(new Color('#a9a5b8')),
  };
  const material = new MeshBasicNodeMaterial();
  material.colorNode = Fn(() => {
    const p = positionGeometry.xy;
    const sd = roundedBox(p, vec2(size[0] / 2, size[1] / 2), float(0.045));

    const lines = (spacing, width) => {
      const g = abs(fract(p.div(spacing).add(0.5)).sub(0.5)).mul(spacing);
      const w = fwidth(p.x).mul(width);
      return max(smoothstep(w, 0, g.x), smoothstep(w, 0, g.y));
    };
    const minor = lines(0.1, 0.9).mul(0.3);
    const major = lines(0.5, 1.3).mul(0.7);
    const falloff = smoothstep(0.0, -0.8, sd); // brighter towards the middle of the glass
    const glass = mix(u.glow.mul(0.94), u.glow, falloff);
    const gridded = mix(glass, u.grid, max(minor, major).mul(step(sd, -0.05)));
    const bezelMask = smoothstep(-0.034, -0.03, sd);
    const top = mix(gridded, u.bezel, bezelMask);

    // Edges: lit from above and slightly in front.
    const light = normalGeometry.dot(vec3(0.2, -0.55, 0.8).normalize()).mul(0.5).add(0.5);
    const side = u.metal.mul(light.mul(0.45).add(0.6));
    return select(normalGeometry.z.greaterThan(0.5), top, side);
  })();
  return { material, uniforms: u };
}

/** The desk around the pad, with the pad's light spilling onto it. */
export function createDeskMaterial({ size }) {
  const u = {
    surround: uniform(new Color('#e6e4ec')),
    spill: uniform(new Color('#f4f2fb')),
    strength: uniform(0.55),
  };
  const material = new MeshBasicNodeMaterial();
  material.colorNode = Fn(() => {
    const p = positionGeometry.xy;
    const sd = roundedBox(p, vec2(size[0] / 2, size[1] / 2), float(0.045));
    const spill = max(sd, 0).mul(-5.5).exp().mul(u.strength);
    const contact = smoothstep(0.05, 0.0, sd).mul(0.12); // a thin shadow where the slab meets the desk
    return mix(mix(u.surround, u.spill, spill), u.surround.mul(0.7), contact);
  })();
  return { material, uniforms: u };
}

/** The soft shadow a lifted sheet casts on whatever is under it (room light from above). */
export function createShadowMaterial() {
  const u = { amount: uniform(0), blur: uniform(0.02), tone: uniform(new Color('#4d4866')) };
  const material = multiply(new MeshBasicNodeMaterial());
  material.colorNode = Fn(() => {
    const sd = roundedBox(positionGeometry.xy, vec2(...HALF), float(0.02));
    return mix(vec3(1), u.tone, smoothstep(u.blur, u.blur.negate(), sd).mul(u.amount));
  })();
  return { material, uniforms: u };
}
