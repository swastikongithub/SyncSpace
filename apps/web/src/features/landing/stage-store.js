// What the light table shows. The landing page's HTML and its story (table-story.js) write it; the
// 3D scene and the still drawing follow it, without React re-rendering in between.
import { OPENING_LINE, OPENING_TEXT, SHEET_IDS } from './sheet-specs.js';

/**
 * @typedef {[number, number]} Range  [from, to) in a page's text
 *
 * @typedef {object} Page          one copy, exactly as its replica stands
 * @property {string} text
 * @property {boolean} slipped     it holds changes the server lacks
 * @property {Range[]} unsent      those changes
 * @property {Range[]} arriving    changes landing on it now, after a reconnection
 * @property {{ who: 'you' | 'ana', index: number }[]} carets
 *
 * @typedef {object} StageState
 * @property {string} chapter
 * @property {boolean} lifted      the visitor lifted their copy to look beneath
 * @property {Record<'key' | 'ana' | 'you', Page>} pages
 * @property {string[]} versions   earlier texts, oldest first (the history chapter)
 * @property {{ id: number, source: 'you' | 'ana', to: 'you' | 'ana' } | null} flow  a reconnection under way
 */

export const blankPage = (text) => ({ text, slipped: false, unsent: [], arriving: [], carets: [] });

/** The page opens with your copy out of line, holding one line the others lack. */
const opening = () => ({
  ...Object.fromEntries(SHEET_IDS.map((id) => [id, blankPage(OPENING_TEXT)])),
  you: { ...blankPage(OPENING_TEXT + OPENING_LINE), slipped: true, unsent: [[OPENING_TEXT.length, OPENING_TEXT.length + OPENING_LINE.length]] },
});

export function createStageStore(initial = {}) {
  /** @type {StageState} */
  let state = {
    chapter: 'hero',
    lifted: false,
    pages: opening(),
    versions: [],
    flow: null,
    ...initial,
  };
  const listeners = new Set();
  return {
    get: () => state,
    set(patch) {
      const next = { ...state, ...patch };
      if (Object.keys(patch).every((key) => Object.is(next[key], state[key]))) return;
      state = next;
      listeners.forEach((listener) => listener(state));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
