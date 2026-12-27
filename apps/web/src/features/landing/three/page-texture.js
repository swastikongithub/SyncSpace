// Draws one copy's page to a texture. The three colour channels are masks, not colours, so the
// material can dry ink and let words land without redrawing: red is where there is print, green
// is print the server lacks, blue is print that is still arriving.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three/webgpu';
import { PAPER } from '../sheet-specs.js';
import { layoutPage, PAGE, splitRuns } from '../text-layout.js';

/** Scene units of the writing's column, and layout units (text-layout.js) to one scene unit. */
const COLUMN = 0.84;
const TOP = 0.6;
const UNIT = PAGE.width / COLUMN;
const TAB_FONT = (scale) => `650 ${36 * scale}px "Atkinson Hyperlegible Next Variable", "Segoe UI", system-ui, sans-serif`;

/** Layout units to the sheet's own coordinates (its middle is the origin, y up). */
export const toSheet = (x, y) => [x / UNIT - COLUMN / 2, TOP - y / UNIT];
export const toSheetSize = (length) => length / UNIT;

const ruler = document.createElement('canvas').getContext('2d');
/** Width of a piece of body text in layout units. */
export function measure(text) {
  ruler.font = PAGE.bodyFont;
  return ruler.measureText(text).width;
}

export const layout = (text) => layoutPage(text, measure);

/** Resolves when the two typefaces the pages are set in can be drawn. */
export const fontsReady = () => Promise.all([document.fonts.load(PAGE.bodyFont), document.fonts.load(PAGE.titleFont), document.fonts.load(TAB_FONT(1))]);

/** @param {number} width  pixels across the sheet */
export function createPageTexture(width, { name, tabAt, tabText = 1 }) {
  const canvas = document.createElement('canvas');
  const height = PAPER.height + PAPER.tab;
  canvas.width = width;
  canvas.height = Math.round(width * height);
  const context = canvas.getContext('2d', { willReadFrequently: false });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = NoColorSpace;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;

  return {
    texture,
    /** @param {import('../stage-store.js').Page} page */
    draw({ text, unsent, arriving }) {
      const scale = width / UNIT;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.fillStyle = '#000';
      context.fillRect(0, 0, canvas.width, canvas.height);
      // From here on: layout units, from the top left of the writing's column.
      context.setTransform(scale, 0, 0, scale, ((PAPER.width - COLUMN) / 2) * width, (PAPER.tab + PAPER.height / 2 - TOP) * width);
      context.textBaseline = 'alphabetic';

      if (name) {
        context.font = TAB_FONT(tabText);
        context.textAlign = 'center';
        context.fillStyle = '#f00';
        context.fillText(name, (tabAt + COLUMN / 2) * UNIT, (TOP - PAPER.height / 2 - PAPER.tab * (0.5 - 0.1 * tabText)) * UNIT);
        context.textAlign = 'left';
      }
      context.fillStyle = '#f00';
      context.font = PAGE.titleFont;
      context.fillText(PAGE.title, 0, PAGE.titleHeight * 0.78);

      context.font = PAGE.bodyFont;
      const marks = [...unsent.map((range) => [...range, '#ff0']), ...arriving.map((range) => [...range, '#f0f'])];
      for (const line of layout(text).lines) {
        // The app's mark in the margin, beside every line the server lacks part of.
        if (unsent.some(([from, to]) => from < line.end && to > line.start)) {
          context.fillStyle = '#ff0';
          context.fillRect(-44, line.top + 6, 9, PAGE.lineHeight - 12);
        }
        for (const run of splitRuns(line.start, line.end, marks)) {
          const mark = marks.find(([from, to]) => run.start >= from && run.end <= to);
          context.fillStyle = mark ? mark[2] : '#f00';
          context.fillText(text.slice(run.start, run.end), measure(text.slice(line.start, run.start)), line.top + PAGE.lineHeight * 0.7);
        }
      }
      texture.needsUpdate = true;
    },
  };
}
