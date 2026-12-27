import { matchRanges } from '@syncspace/shared/search';

/** Text with what was searched for marked. The text is only ever text, never markup. */
export function Marked({ text, query }) {
  const parts = [];
  let at = 0;
  for (const [start, end] of matchRanges(text, query)) {
    parts.push(
      text.slice(at, start),
      <mark key={start} className="rounded-[2px] bg-carbon/22 text-ink">
        {text.slice(start, end)}
      </mark>,
    );
    at = end;
  }
  return [...parts, text.slice(at)];
}
