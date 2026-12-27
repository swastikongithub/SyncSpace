// The arithmetic of a camera, shared by the 3D scenes and the still drawings in HTML that stand in
// for them, so both put everything in the same place. Points and directions are [x, y, z] in scene
// units: x right, y up, z towards the reader.
export const DEG = Math.PI / 180;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** A camera at `eye` looking at `target`, for a stage of `size` pixels. `fov`: top to bottom, degrees. */
export function lensFor(size, fov, eye, target) {
  const gaze = minus(target, eye);
  const away = Math.hypot(...gaze);
  const forward = gaze.map((n) => n / away);
  const level = Math.hypot(forward[0], forward[2]);
  const right = [-forward[2] / level, 0, forward[0] / level];
  const up = [-right[2] * forward[1], right[2] * forward[0] - right[0] * forward[2], right[0] * forward[1]];
  return { eye, right, up, forward, focal: size.height / 2 / Math.tan((fov * DEG) / 2) };
}

/** Where a point is seen, in pixels from the middle of the stage. */
export function seen(lens, point) {
  const from = minus(point, lens.eye);
  const scale = lens.focal / dot(lens.forward, from);
  return [dot(lens.right, from) * scale, -dot(lens.up, from) * scale];
}

/**
 * The CSS transform that puts an element where the camera sees a flat surface. The element's own
 * middle is `origin`; it is drawn at `unit` pixels to a scene unit, with its origin of
 * transformation at the middle of the stage.
 */
export function planeTransform({ eye, right, up, forward, focal }, { origin, across, down }, unit) {
  const column = (v) => [focal * dot(right, v), -focal * dot(up, v), 0, dot(forward, v)];
  const columns = [column(across.map((n) => n / unit)), column(down.map((n) => n / unit)), [0, 0, 1, 0], column(minus(origin, eye))];
  return `matrix3d(${columns.flat().map((n) => +n.toFixed(7)).join(',')})`;
}
