// How a copy's text sits on its sheet: a fixed heading, then the replica's text word-wrapped to
// the page width. Pure, with the text measurer passed in, so the 3D renderer (canvas), the
// droplets (where unsent text is) and the tests all share one layout.

/** The page in layout units (the 3D canvas uses these as pixels at full resolution). */
export const PAGE = {
  width: 1024,
  height: 1463, // the content frame's aspect: 0.84 x 1.2 scene units
  title: 'Lab notes, week 6',
  titleFont: '600 60px "Literata Variable", "Iowan Old Style", Georgia, serif',
  titleHeight: 76,
  bodyFont: '400 42px "Literata Variable", "Iowan Old Style", Georgia, serif',
  lineHeight: 64,
  textHeight: 46, // a caret's height
  bodyTop: 76 + 44,
  paragraphGap: 20,
};

/**
 * @param {string} text
 * @param {(text: string) => number} measure  width of `text` in the body font, layout units
 * @returns {{ lines: { start: number, end: number, top: number }[], height: number }}
 *   each line covers text[start, end); `top` is the line's top edge in layout units
 */
export function layoutPage(text, measure) {
  const lines = [];
  let top = PAGE.bodyTop;
  let paragraphStart = 0;
  const paragraphs = text.split('\n');
  paragraphs.forEach((paragraph, index) => {
    const base = paragraphStart;
    let lineStart = 0;
    if (paragraph.length === 0) {
      lines.push({ start: base, end: base, top });
      top += PAGE.lineHeight;
    }
    while (lineStart < paragraph.length) {
      let end = paragraph.length;
      if (measure(paragraph.slice(lineStart, end)) > PAGE.width) {
        // The longest run of whole words that fits; a word longer than a line is broken.
        let fit = lineStart;
        let lastSpace = -1;
        for (let i = lineStart + 1; i <= paragraph.length; i += 1) {
          if (measure(paragraph.slice(lineStart, i)) > PAGE.width) break;
          fit = i;
          if (paragraph[i - 1] === ' ') lastSpace = i;
        }
        end = lastSpace > lineStart ? lastSpace : Math.max(fit, lineStart + 1);
      }
      lines.push({ start: base + lineStart, end: base + end, top });
      top += PAGE.lineHeight;
      lineStart = end;
    }
    paragraphStart = base + paragraph.length + 1;
    if (index < paragraphs.length - 1) top += PAGE.paragraphGap;
  });
  return { lines, height: top };
}

function lineOf(layout, index) {
  const { lines } = layout;
  for (let i = 0; i < lines.length; i += 1) {
    const next = lines[i + 1];
    if (index >= lines[i].start && (index < lines[i].end || !next || index < next.start)) return lines[i];
  }
  return lines[lines.length - 1];
}

/** Where a caret before `index` is drawn, in layout units. */
export function caretAt(layout, text, index, measure) {
  const line = lineOf(layout, index);
  if (!line) return null;
  const at = Math.min(Math.max(index, line.start), line.end);
  return { x: measure(text.slice(line.start, at)), top: line.top + (PAGE.lineHeight - PAGE.textHeight) / 2, height: PAGE.textHeight };
}

/** Rectangles covering text[from, to), one per line, in layout units. */
export function rangeRects(layout, text, from, to, measure) {
  const rects = [];
  for (const line of layout.lines) {
    const start = Math.max(from, line.start);
    const end = Math.min(to, line.end);
    if (end <= start) continue;
    const x0 = measure(text.slice(line.start, start));
    const x1 = measure(text.slice(line.start, end));
    if (x1 - x0 < 1) continue;
    rects.push({ x0, x1, top: line.top, height: PAGE.lineHeight });
  }
  return rects;
}

/** Splits a line into runs that are inside or outside the given [from, to) ranges. */
export function splitRuns(start, end, ranges) {
  const cuts = new Set([start, end]);
  for (const [from, to] of ranges) {
    if (from > start && from < end) cuts.add(from);
    if (to > start && to < end) cuts.add(to);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const runs = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [a, b] = [points[i], points[i + 1]];
    runs.push({ start: a, end: b, marked: ranges.some(([from, to]) => a >= from && b <= to) });
  }
  return runs;
}
