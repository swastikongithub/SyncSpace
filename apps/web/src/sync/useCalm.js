import { useEffect, useState } from 'react';
import { SAVING, SENDING } from './status.js';

/** How long writing must have been stored and quiet before the words say so. */
const QUIET_MS = 800;
/** How long a returning copy may take to be stored before "Sending…" is worth saying. */
const BRIEF_MS = 400;

/** True while `on`, and for a moment after. With `through` it ends at once. */
function useLinger(on, through = false) {
  const [kept, setKept] = useState(false);
  if (on && !through && !kept) setKept(true);
  if (through && kept) setKept(false);
  useEffect(() => {
    if (on || !kept) return undefined;
    const timer = setTimeout(() => setKept(false), QUIET_MS);
    return () => clearTimeout(timer);
  }, [on, kept]);
  return on || kept;
}

/** True once `on` has lasted `ms`. */
function useLasting(on, ms) {
  const [lasted, setLasted] = useState(false);
  if (!on && lasted) setLasted(false);
  useEffect(() => {
    if (!on) return undefined;
    const timer = setTimeout(() => setLasted(true), ms);
    return () => clearTimeout(timer);
  }, [on, ms]);
  return on && lasted;
}

const wordsOf = (summary) => summary && [summary.headline, summary.verdict.title, summary.verdict.detail, summary.server.label].join('|');

/**
 * The same summary with its words held steady, so that nothing said is on screen for a blink.
 *
 * - While someone writes on a working connection every letter is unsent for a few milliseconds.
 *   "Sending…" and "Saving…" stay until all of it is stored and the writing has paused.
 * - When a cut-off copy comes back, "13 edits are only on this device" stays until the server has
 *   confirmed them, and "Sending…" is said only if that takes a while. So the words change once,
 *   in the same moment as the copy goes back in line.
 *
 * Good news may come a moment late, never early; trouble is shown at once. What it returns is
 * marked `calm` and passes through a second time unchanged.
 */
export function useCalm(summary, slipped = false) {
  const given = Boolean(summary?.calm);
  const mark = given ? null : summary?.mark;
  const sending = useLinger(mark === 'sending', slipped);
  const saving = useLinger(!given && summary?.device === SAVING);
  const [held, setHeld] = useState(null);
  const long = useLasting(mark === 'sending' && slipped, BRIEF_MS);
  if (mark === 'held' && wordsOf(held) !== wordsOf(summary)) setHeld(summary);
  if (mark !== 'held' && held && (mark !== 'sending' || long)) setHeld(null);

  if (!summary || given) return summary;
  const { device } = summary;
  let shown = summary;
  if (mark === 'sending' && slipped && held && !long) shown = held;
  else if (sending && mark === 'register') shown = { ...summary, ...SENDING };
  return { ...shown, device: saving && device.tone === 'ok' ? SAVING : device, calm: true };
}
