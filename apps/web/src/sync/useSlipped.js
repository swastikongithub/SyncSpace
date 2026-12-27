import { useEffect, useRef, useState } from 'react';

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

/**
 * The same for everyone else here: `people`, each with `slipped`. One place decides, so a person's
 * sheet and the words beside their name change together.
 */
export function usePeopleSlipped(people) {
  const [out, setOut] = useState(() => new Set());
  const timers = useRef(new Map());

  useEffect(() => {
    const waiting = new Set(people.filter((person) => person.unsynced).map((person) => person.id));
    for (const [id, timer] of timers.current) {
      if (waiting.has(id)) continue;
      clearTimeout(timer);
      timers.current.delete(id);
      setOut((current) => (current.has(id) ? new Set([...current].filter((other) => other !== id)) : current));
    }
    for (const id of waiting) {
      if (!timers.current.has(id)) timers.current.set(id, setTimeout(() => setOut((current) => new Set(current).add(id)), PATIENCE_MS));
    }
  }, [people]);

  useEffect(() => {
    const running = timers.current;
    return () => {
      running.forEach(clearTimeout);
      running.clear();
    };
  }, []);

  return people.map((person) => ({ ...person, slipped: Boolean(person.unsynced) && out.has(person.id) }));
}
