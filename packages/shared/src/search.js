// What counts as a match when searching, in one place: the server finds documents with it, and
// the web app marks the matches with it and uses it to look through titles offline.
//
// Upper and lower case are the same; accents are not (“resume” does not find “résumé”). Several
// words must appear together in that order. Any space matches any run of spaces or line breaks,
// because a snippet shows those as one space.

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function searchPattern(query, flags = 'iu') {
  return new RegExp(query.trim().split(/\s+/).map(escapeRegExp).join('\\s+'), flags);
}

/** Every match of `query` in `text`, as [start, end] positions in order. */
export function matchRanges(text, query) {
  if (!text || !query.trim()) return [];
  return [...text.matchAll(searchPattern(query, 'giu'))].map((match) => [match.index, match.index + match[0].length]);
}
