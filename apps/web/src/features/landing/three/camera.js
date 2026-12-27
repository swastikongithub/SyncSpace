// Where the camera looks from in each part of the story. A view names the part of the table that
// must fit (`width` by `height`, in scene units, around x and z), so the words stay as large as the
// stage allows at any shape. `wide` is the stage beside the text; `narrow` is the band on a phone,
// which shows the top of the page, where the writing is.
const DEG = Math.PI / 180;

const VIEWS = {
  wide: {
    together: { elevation: 68, yaw: -7, width: 1.2, height: 1.12, x: 0, z: -0.24 },
    apart: { elevation: 66, yaw: -6, width: 1.66, height: 1.3, x: 0.23, z: -0.14 },
    history: { elevation: 72, yaw: -4, width: 2.0, height: 1.72, x: -0.14, z: 0.0 },
    demo: { elevation: 68, yaw: -5, width: 2.02, height: 1.3, x: 0, z: -0.12 },
  },
  narrow: {
    together: { elevation: 66, yaw: -5, width: 1.1, height: 0.84, x: 0, z: -0.34 },
    apart: { elevation: 64, yaw: -5, width: 1.18, height: 1.06, x: 0.03, z: -0.22 },
    history: { elevation: 70, yaw: -3, width: 1.96, height: 1.72, x: -0.14, z: 0.0 },
    demo: { elevation: 66, yaw: -4, width: 1.3, height: 1.04, x: 0, z: -0.2 },
  },
};

/** Close in on the words while the copies are together; back far enough for both when they are not. */
export function viewFor({ chapter, pages, lifted }, narrow) {
  const apart = lifted || Object.values(pages).some((page) => page.slipped);
  const view = chapter === 'history' ? 'history' : !apart ? 'together' : chapter === 'try' ? 'demo' : 'apart';
  return VIEWS[narrow ? 'narrow' : 'wide'][view];
}

/** Places the camera for a view, leaning a little with the pointer (`px`, `py`: -1 to 1). */
export function aim(camera, size, { elevation, yaw, width, height, x, z, px, py }) {
  const halfV = (camera.fov * DEG) / 2;
  const halfH = Math.atan(Math.tan(halfV) * (size.width / Math.max(1, size.height)));
  const up = (elevation - py * 1.6) * DEG;
  const around = (yaw + px * 2.4) * DEG;
  const distance = Math.max(width / 2 / Math.tan(halfH), (height / 2) * (Math.sin(up) / Math.tan(halfV) + Math.cos(up)));
  camera.position.set(x + distance * Math.cos(up) * Math.sin(around), distance * Math.sin(up), z + distance * Math.cos(up) * Math.cos(around));
  camera.lookAt(x, 0, z);
}
