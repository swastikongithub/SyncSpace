// The laptop, the server and the phone: their sizes, where they stand, and what each part of the
// scene shows at any moment. Pure, and shared by the 3D scene (three/devices.js) and the HTML
// drawing that stands in for it (DeviceDrawing.jsx), so the two always agree.
import { DEG, lensFor, seen } from './lens.js';

/** Scene units; the laptop's screen is 1.6 wide. */
export const LAPTOP = { width: 1.66, depth: 1.08, base: 0.045, lid: 1.06, lidThickness: 0.026, tilt: 15, screen: [1.6, 1] };
export const PHONE = { width: 0.402, height: 0.846, thickness: 0.036, tilt: 17, screen: [0.378, 0.818] };
export const SERVER = { width: 0.36, depth: 0.34, shelf: 0.062, gap: 0.012, shelves: 3 };
export const TAB = { width: 0.3, height: 0.082 };
export const MARK = 0.2;
/** Ana's new line: on a strip of paper on its way, and a paper flag beside it on each screen. */
export const WORDS = { text: 'Ask why real engines fall short of Carnot', width: 0.95, height: 0.105 };
export const FLAG = { width: 0.075, height: 0.034 };
/** Where the pictures of the app show that line: its middle, by share of the screen. */
const LINE = { laptop: [0.52, 0.849], phone: [0.54, 0.891] };
export const SERVER_HEIGHT = SERVER.shelves * SERVER.shelf + (SERVER.shelves - 1) * SERVER.gap;

const FOV = 15; // a long lens: the devices keep their proportions

/**
 * Each device stands behind its mark on one line across the desk. `out` is how far the phone is
 * moved when it is cut off. On a phone's screen the laptop stands further back, its page still
 * showing, and the phone is nearer.
 */
const LAYOUT = {
  // server.words: where the strip of paper stops, over the server but inside the picture.
  wide: {
    line: 0.72,
    laptop: { x: -0.42, z: 0, yaw: 3, mark: -0.42 },
    server: { x: 0.69, z: 0.32, yaw: -4, words: 0.62 },
    phone: { x: 1.13, z: 0.4, yaw: -6, scale: 1 },
    out: { x: 0.24, z: 0.08, yaw: -9 },
    view: { target: [0.15, 0.455, 0], width: 2.96, height: 1.63, elevation: 15, yaw: -1 },
  },
  narrow: {
    line: 0.72,
    laptop: { x: -0.2, z: -0.5, yaw: 2, mark: -0.46 }, // clear of the server's
    server: { x: -0.22, z: 0.4, yaw: 6, words: 0.04 },
    phone: { x: 0.31, z: 0.4, yaw: -5, scale: 1.1 },
    out: { x: 0.14, z: 0.06, yaw: -9 },
    view: { target: [0.125, 0.485, 0], width: 1.28, height: 1.7, elevation: 15, yaw: -1 },
  },
};

export const layoutFor = (narrow) => LAYOUT[narrow ? 'narrow' : 'wide'];

/** The camera for a stage of this size, leaning a little with the pointer (`px`, `py`: -1 to 1). */
export function lensForStage(size, narrow, { px = 0, py = 0 } = {}) {
  const { target, width, height, elevation, yaw } = layoutFor(narrow).view;
  const half = Math.tan((FOV * DEG) / 2);
  const away = Math.max(height / 2 / half, width / 2 / (half * (size.width / Math.max(1, size.height))));
  const up = (elevation - py * 1.2) * DEG;
  const around = (yaw + px * 2.2) * DEG;
  const eye = [target[0] + away * Math.cos(up) * Math.sin(around), target[1] + away * Math.sin(up), target[2] + away * Math.cos(up) * Math.cos(around)];
  return { ...lensFor(size, FOV, eye, target), fov: FOV, target };
}

/** Pixels to a scene unit in the middle of the stage: the size to draw things at to be sharp there. */
export function unitFor(size, narrow) {
  const { focal, eye, target } = lensForStage(size, narrow);
  return focal / Math.hypot(...eye.map((n, axis) => n - target[axis]));
}

/** Where the phone stands when it is `slip` of the way out of line (0 in line, 1 cut off). */
export function phoneAt(slip, narrow) {
  const { phone, out } = layoutFor(narrow);
  return { x: phone.x + out.x * slip, z: phone.z + out.z * slip, yaw: phone.yaw + out.yaw * slip, scale: phone.scale };
}

/**
 * The phone as a hand meets it, in pixels from the middle of the stage: its middle, half its size
 * (with a little to spare), and its whole way out of line.
 */
export function phoneOnStage(lens, slip, narrow) {
  const middle = (at) => {
    const { x, z, scale } = phoneAt(at, narrow);
    return seen(lens, [x, (PHONE.height / 2) * scale, z]);
  };
  const [from, to] = [middle(0), middle(1)];
  const { scale } = layoutFor(narrow).phone;
  const pixels = (lens.focal / Math.hypot(...lens.eye.map((n, axis) => n - lens.target[axis]))) * scale;
  return { middle: middle(slip), half: [PHONE.width * 0.6 * pixels, PHONE.height * 0.55 * pixels], way: to.map((n, axis) => n - from[axis]) };
}

/** A direction or point of something that stands at (x, z), turned by `yaw` and leaning back by `tilt`. */
function turned([x, y, z], yaw, tilt) {
  const [ct, st, cy, sy] = [Math.cos(tilt * DEG), Math.sin(tilt * DEG), Math.cos(yaw * DEG), Math.sin(yaw * DEG)];
  const [ty, tz] = [y * ct + z * st, z * ct - y * st];
  return [x * cy + tz * sy, ty, tz * cy - x * sy];
}

/** An upright face of a device: its middle (`at`, from where its foot stands) and its directions. */
function face(stand, at, tilt = 0, lift = 0) {
  const scale = stand.scale ?? 1;
  const [x, y, z] = turned(at.map((n) => n * scale), stand.yaw, tilt);
  const [fx, fy, fz] = Array.isArray(lift) ? turned(lift, stand.yaw, 0) : [0, lift, 0];
  return { origin: [stand.x + x + fx, y + fy, stand.z + z + fz], across: turned([scale, 0, 0], stand.yaw, tilt), down: turned([0, -scale, 0], stand.yaw, tilt) };
}
const lying = (stand, [x, y, z]) => {
  const at = turned([x, y, z], stand.yaw, 0);
  return { origin: [stand.x + at[0], at[1], stand.z + at[2]], across: turned([1, 0, 0], stand.yaw, 0), down: turned([0, 0, 1], stand.yaw, 0) };
};

/** A place on a screen, by share of its picture. */
const onScreen = ([width, height], middle, [x, y]) => [(x - 0.5) * width, middle + (0.5 - y) * height, 0.004];
const hinge = [0, LAPTOP.base, -LAPTOP.depth / 2];
const laptopLine = (laptop, x = LINE.laptop[0]) => face(laptop, onScreen(LAPTOP.screen, LAPTOP.lid / 2, [x, LINE.laptop[1]]), LAPTOP.tilt, hinge);

/**
 * The strip of paper that carries Ana's line: `at` 0 on the phone, wherever that is now, 1 over the
 * server, 2 where the line belongs on the laptop. It comes off one page and lies down on the other.
 */
export function stripAt(at, slip, narrow) {
  const { laptop, server } = layoutFor(narrow);
  const phone = phoneAt(slip, narrow);
  const [px, py, pz] = face(phone, onScreen(PHONE.screen, PHONE.height / 2, LINE.phone), PHONE.tilt).origin;
  const stops = [
    [px - 0.2, py + 0.03, pz + 0.04, 0.6, phone.yaw],
    [server.words, SERVER_HEIGHT + TAB.height + 0.2, server.z + 0.2, 1, 0],
    [...laptopLine(laptop).origin, 0.6, laptop.yaw],
  ];
  const leg = at < 1 ? 0 : 1;
  const share = at - leg;
  const [x, y, z, scale, yaw] = stops[leg].map((n, axis) => n + (stops[leg + 1][axis] - n) * share);
  return face({ x, z, yaw, scale }, [0, 0, 0], LAPTOP.tilt, y + 0.05 * Math.sin(Math.PI * share));
}

/** The scene's flat faces, for the HTML drawing: name -> { origin, across, down } (lens.js). */
export function facesFor(slip, narrow) {
  const { laptop, server, line, phone: inLine } = layoutFor(narrow);
  const phone = phoneAt(slip, narrow);
  const onDesk = (x, z, y = 0.001) => ({ origin: [x, y, z], across: [1, 0, 0], down: [0, 0, 1] });
  return {
    deck: lying(laptop, [0, LAPTOP.base, 0]),
    lid: face(laptop, [0, LAPTOP.lid / 2, 0], LAPTOP.tilt, hinge),
    laptopTab: face(laptop, [LAPTOP.width / 2 - 0.28, LAPTOP.lid + TAB.height / 2 - 0.006, -LAPTOP.lidThickness], LAPTOP.tilt, hinge),
    serverTop: lying(server, [0, SERVER_HEIGHT, 0]),
    serverFront: face(server, [0, SERVER_HEIGHT / 2, SERVER.depth / 2]),
    serverTab: face(server, [0, SERVER_HEIGHT + TAB.height / 2, -SERVER.depth / 2]),
    phone: face(phone, [0, PHONE.height / 2, 0], PHONE.tilt),
    phoneTab: face(phone, [0, PHONE.height + TAB.height / 2 - 0.006, -PHONE.thickness], PHONE.tilt),
    laptopFlag: laptopLine(laptop, 1),
    phoneFlag: face(phone, onScreen(PHONE.screen, PHONE.height / 2, [-0.02, LINE.phone[1]]), PHONE.tilt),
    line: onDesk((laptop.mark + inLine.x) / 2, line),
    atLaptop: onDesk(laptop.mark, line),
    atServer: onDesk(server.x, line),
    atPhone: onDesk(inLine.x, line),
    mark: onDesk(phone.x, line + phone.z - inLine.z), // the phone's own, which goes where it goes
  };
}

/** What the scene shows; everything that moves is one of these numbers. */
export const OPENING = {
  slip: 1, // the phone: 0 in line, 1 cut off
  waiting: 1, // the phone's screen, by share: a line the server lacks,
  stored: 0, // everything stored,
  offline: 0, // offline with nothing waiting
  arrived: 0, // the laptop's screen has the phone's line
  words: 0, // how far the strip of paper has come; see stripAt
  paper: 0, // how much of the strip shows
  carrying: 0, // the server's tab, while it holds words it has not stored yet
};

const [RECONNECT, CUT_OFF] = ['Reconnect the phone', 'Take the phone offline'];
/** The longer of the button's two labels, which it always keeps room for. */
export const WIDEST_ACTION = CUT_OFF;

/**
 * What the phone's button does next, and what to say about where things stand.
 * @param {{ online: boolean, line: 'phone' | 'server' | 'stored' }} state  line: how far the phone
 *   knows its new line to have come. At 'server' it is there, but the phone was cut off before
 *   the server confirmed that it had stored it.
 */
export function describe({ online, line }) {
  if (online) {
    const status = line === 'stored' ? 'The phone is online. The server and the laptop have the line too.' : 'The phone is online. The line is on its way to the server and the laptop.';
    return { action: CUT_OFF, status };
  }
  const status = {
    phone: 'The phone is offline. Its new line is only on the phone.',
    server: 'The phone is offline. The server has the line, but has not confirmed it.',
    stored: 'The phone is offline. Nothing on it is waiting to be sent.',
  }[line];
  return { action: RECONNECT, status };
}
