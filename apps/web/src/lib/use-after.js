import { useEffect, useState } from 'react';

/** True once `on` has lasted `ms`: what is over sooner never shows that it was waiting. */
export function useLasting(on, ms) {
  const [lasted, setLasted] = useState(false);
  if (!on && lasted) setLasted(false);
  useEffect(() => {
    if (!on) return undefined;
    const timer = setTimeout(() => setLasted(true), ms);
    return () => clearTimeout(timer);
  }, [on, ms]);
  return on && lasted;
}

/** The same, counted from when the component appeared. */
export const useAfter = (ms) => useLasting(true, ms);
