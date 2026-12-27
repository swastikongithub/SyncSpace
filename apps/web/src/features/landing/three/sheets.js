// Builds the light table's objects: the glass, one sheet per copy (with the shadow it casts when
// lifted), and smaller proofs of earlier versions. Plain three.js objects; the engine moves them.
import { ExtrudeGeometry, Group, Mesh, PlaneGeometry, Shape } from 'three/webgpu';
import { PAPER, SHEET_IDS, SHEET_SPECS, VERSION_IDS, VERSION_SPECS } from '../sheet-specs.js';
import { createDeskMaterial, createPadMaterial, createShadowMaterial, createSheetMaterial } from './materials.js';
import { createPageTexture } from './page-texture.js';

const DEG = Math.PI / 180;
const TABLE_SIZE = [2.3, 1.94];
const PAD_THICKNESS = 0.04;

function padGeometry([width, height], depth) {
  const r = 0.045;
  const w = width / 2;
  const h = height / 2;
  const shape = new Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.absarc(w - r, -h + r, r, -Math.PI / 2, 0);
  shape.lineTo(w, h - r);
  shape.absarc(w - r, h - r, r, 0, Math.PI / 2);
  shape.lineTo(-w + r, h);
  shape.absarc(-w + r, h - r, r, Math.PI / 2, Math.PI);
  shape.lineTo(-w, -h + r);
  shape.absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5);
  return new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 });
}

/** The paper and the strip its tab stands in, with the paper's middle at the origin. */
function sheetGeometry(margin = 0) {
  const geometry = new PlaneGeometry(PAPER.width + margin * 2, PAPER.height + PAPER.tab + margin * 2, 12, 20);
  geometry.translate(0, PAPER.tab / 2, 0);
  return geometry;
}

function flat(mesh, order) {
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = order;
  const holder = new Group();
  holder.add(mesh);
  return holder;
}

/** @param {number} order  its place in the pile, from the bottom */
function createSheet(spec, order, pixels) {
  const page = createPageTexture(pixels, spec);
  const { material, uniforms } = createSheetMaterial(spec, page.texture);
  const mesh = new Mesh(sheetGeometry(), material);
  const shadowParts = createShadowMaterial();
  const shadowMesh = new Mesh(sheetGeometry(0.25), shadowParts.material);
  const holder = flat(mesh, order * 2 + 1);
  const shadow = flat(shadowMesh, order * 2);
  return {
    page,
    mesh,
    holder,
    shadow,
    uniforms,
    /** Puts the sheet where `pose` says. */
    place({ x, z, turn, lift: height, visible = 1, scale = 1 }) {
      const lift = Math.max(0, height); // a spring may dip below the glass; paper does not
      // Copies in line lie flat on each other; drawing order, not height, says which is on top.
      holder.position.set(x, 0.001 + lift, z);
      holder.rotation.y = -turn * DEG;
      holder.scale.setScalar(scale);
      holder.visible = visible > 0.002;
      uniforms.visible.value = visible;
      uniforms.curl.value = Math.min(lift * 1.4, 0.4);
      // Its shadow falls away from the room light and softens with height.
      shadow.position.set(x + lift * 0.28, 0.0006, z + lift * 0.2);
      shadow.rotation.y = -turn * DEG;
      shadow.visible = lift > 0.002 && visible > 0.002;
      shadowParts.uniforms.amount.value = Math.min(lift * 3, 0.32) * visible;
      shadowParts.uniforms.blur.value = 0.012 + lift * 0.35;
    },
    dispose() {
      page.texture.dispose();
    },
  };
}

export function createTableScene({ pixels }) {
  const root = new Group();

  const padParts = createPadMaterial({ size: TABLE_SIZE });
  const pad = new Mesh(padGeometry(TABLE_SIZE, PAD_THICKNESS), padParts.material);
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = -PAD_THICKNESS;
  const deskParts = createDeskMaterial({ size: TABLE_SIZE });
  const desk = new Mesh(new PlaneGeometry(9, 9), deskParts.material);
  desk.rotation.x = -Math.PI / 2;
  desk.position.y = -PAD_THICKNESS;
  root.add(pad, desk);

  const sheets = {
    ...Object.fromEntries(VERSION_IDS.map((id, index) => [id, createSheet(VERSION_SPECS[id], index + 1, Math.round(pixels * 0.75))])),
    ...Object.fromEntries(SHEET_IDS.map((id, index) => [id, createSheet(SHEET_SPECS[id], index + 1 + VERSION_IDS.length, pixels)])),
  };
  for (const sheet of Object.values(sheets)) root.add(sheet.shadow, sheet.holder);

  return {
    root,
    sheets,

    setColours({ surround, spill, spillStrength, glow, grid, bezel, metal, paper }) {
      for (const sheet of Object.values(sheets)) sheet.uniforms.light.value = paper;
      deskParts.uniforms.surround.value.set(surround);
      deskParts.uniforms.spill.value.set(spill);
      deskParts.uniforms.strength.value = spillStrength;
      padParts.uniforms.glow.value.set(glow);
      padParts.uniforms.grid.value.set(grid);
      padParts.uniforms.bezel.value.set(bezel);
      padParts.uniforms.metal.value.set(metal);
    },

    dispose() {
      Object.values(sheets).forEach((sheet) => sheet.dispose());
      root.traverse((object) => {
        if (object.isMesh) {
          object.geometry.dispose();
          object.material.dispose();
        }
      });
    },
  };
}
