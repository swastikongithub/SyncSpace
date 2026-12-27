import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { aim, flatten, FOV, standFor, tableTransform, viewFor } from './camera.js';
import { pose } from './sheet-specs.js';
import { createStageStore } from './stage-store.js';

/** What a CSS matrix3d does to a point of the flat drawing, from the middle of the stage. */
function throughCss(transform, x, y) {
  const m = transform.slice(9, -1).split(',').map(Number);
  const w = m[3] * x + m[7] * y + m[15];
  return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w];
}

describe('the still drawing and the 3D table', () => {
  const state = createStageStore().get(); // opens with your copy slipped aside
  for (const [name, size, narrow] of [
    ['a computer', { width: 855, height: 756 }, false],
    ['a phone', { width: 390, height: 300 }, true],
  ]) {
    it(`put every sheet in the same place on ${name}, so nothing jumps when the 3D arrives`, () => {
      const view = viewFor(state, narrow);
      const camera = new PerspectiveCamera(FOV, size.width / size.height, 0.05, 40);
      aim(camera, size, view);
      camera.updateMatrixWorld();
      const unit = 500;
      const css = tableTransform(size, view, unit);
      for (const place of [pose('key', { narrow }), pose('you', { slipped: true, narrow })]) {
        const seen = new Vector3(place.x, place.lift, place.z).project(camera);
        const flat = flatten(place, standFor(size, view));
        const [x, y] = throughCss(css, flat.x * unit, flat.z * unit);
        expect(x).toBeCloseTo((seen.x * size.width) / 2, 1);
        expect(y).toBeCloseTo((-seen.y * size.height) / 2, 1);
      }
    });
  }
});
