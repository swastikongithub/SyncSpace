import { useEffect, useState } from 'react';

/** How long an edit may be on its way before its copy is shown out of line. */
const PATIENCE_MS = 1000;

/**
 * Whether to show a copy out of line with the others. Edits on a working connection are stored
 * within moments; moving for each keystroke would fidget beside the words being written. So a copy
 * slips at once when it is cut off, or when an edit has waited a while, and then stays out until
 * everything it held is stored.
 */
export function useSlipped(unsent, connected) {
  const [slipped, setSlipped] = useState(false);
  if (slipped && !unsent) setSlipped(false);
  if (!slipped && unsent && !connected) setSlipped(true);

  useEffect(() => {
    if (!unsent) return undefined;
    const timer = setTimeout(() => setSlipped(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [unsent]);

  return slipped && unsent;
}
