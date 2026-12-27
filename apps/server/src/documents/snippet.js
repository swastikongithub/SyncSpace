import { searchPattern } from '@syncspace/shared/search';

// Enough before the match to place it, and little enough that the match is still in the first
// two lines on a phone.
const BEFORE = 50;
const AFTER = 150;
const segmenter = new Intl.Segmenter(undefined, { granularity: 'word' });
const words = (text) => [...segmenter.segment(text)];
const join = (segments) => segments.map((part) => part.segment).join('');

/**
 * The first match with the words around it, on one line, or null. It starts and ends at whole
 * words, with an ellipsis where the text was cut.
 */
export function snippetAround(text, query) {
  const match = searchPattern(query).exec(text);
  if (!match) return null;
  const matchEnd = match.index + match[0].length;
  const start = Math.max(0, match.index - BEFORE);
  const end = Math.min(text.length, matchEnd + AFTER);
  let before = text.slice(start, match.index);
  let after = text.slice(matchEnd, end);
  if (start > 0) {
    // The first word may be half of one.
    const rest = words(before).slice(1);
    const first = rest.findIndex((part) => part.isWordLike);
    before = first < 0 ? '' : join(rest.slice(first));
  }
  if (end < text.length) after = join(words(after).slice(0, -1));
  const line = `${before}${match[0]}${after}`.replace(/\s+/g, ' ').trim();
  return `${start > 0 ? '…' : ''}${line}${end < text.length ? '…' : ''}`;
}
