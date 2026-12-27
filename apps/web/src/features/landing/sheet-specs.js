// The copies on the light table: whose each one is, its colours, and how it can lie. Shared by the
// 3D scene and the still drawing, so it must not import three.js.

/** Bottom to top. The page opens with every copy exactly on top of the others. */
export const SHEET_IDS = ['key', 'ana', 'you'];
export const VERSION_IDS = ['v1', 'v2'];

/** Scene units: a sheet is one wide. Its tab, with the name of whoever holds it, stands above it. */
export const PAPER = { width: 1, height: 1.414, tab: 0.085 };

/** Words every copy has stored are in this ink; words the others lack are in their holder's. */
export const INK = '#211d33';

export const SHEET_SPECS = {
  // The first two tabs are at the left, so they still show when your copy slides over the rest.
  key: { name: 'Server', device: 'server', paper: '#ffffff', tabPaper: '#dcdfe6', wet: '#4c5262', tabAt: -0.38, tabWidth: 0.17 },
  ana: { name: 'Ana’s phone', device: 'phone', paper: '#fffafb', tabPaper: '#f8c9d3', wet: '#a42a4b', tabAt: -0.175, tabWidth: 0.22 },
  you: { name: 'Your laptop', device: 'laptop', paper: '#fdfcff', tabPaper: '#dcd2fa', wet: '#4b3fc4', tabAt: 0.36, tabWidth: 0.22 },
};

/** Earlier versions, oldest first: `after` which chapters of the story each was kept. */
export const VERSION_SPECS = {
  v1: { name: 'First version', after: [], paper: '#ffffff', tabPaper: '#dcdfe6', wet: INK, tabAt: -0.22, tabWidth: 0.46, tabText: 1.9 },
  v2: { name: 'Before you went offline', after: ['hero', 'together'], paper: '#ffffff', tabPaper: '#dcdfe6', wet: INK, tabAt: -0.03, tabWidth: 0.84, tabText: 1.9 },
};

const IN_LINE = { x: 0, z: 0, turn: 0, lift: 0 };

/**
 * Where a copy lies, in scene units and degrees (x right, z towards the reader). A copy with
 * unsent changes slides aside, far enough to read both pages; on a narrow stage, where there is no
 * aside, it slides down the page instead.
 */
export function pose(id, { slipped, lifted, narrow, aside }) {
  if (slipped) {
    const side = id === 'ana' ? -1 : 1;
    return narrow ? { x: 0.05 * side, z: 0.27, turn: 2 * side, lift: 0.08 } : { x: 0.46 * side, z: 0.05, turn: 2.5 * side, lift: 0.09 };
  }
  if (lifted) return { x: 0.3, z: 0.12, turn: 4, lift: 0.16 };
  return aside ? { ...IN_LINE, x: 0.24 } : IN_LINE;
}

/** How a sheet and the view of it move: as one, so a sheet never leaves the picture on its way. */
export const MOVE = { aside: { duration: 0.75, ease: 'power3.out' }, back: { duration: 0.5, ease: 'power3.out' } };

/**
 * Seconds from a reconnection to each thing it causes. As in the app (server/src/collab/room.js),
 * the server passes the words on at once and stores them next; only then do they stop being unsent.
 */
export const TIMING = { toServer: 1.0, fromServer: 1.4, toCopies: 1.7, stored: 2.0, backInLine: 2.2, end: 3.2 };

/** What every copy says when the page opens, and the line only yours has. */
export const OPENING_TEXT = 'Lab meeting moved to Thursday. Bring the results.';
export const OPENING_LINE = '\nRoom 214 is booked from two.';
