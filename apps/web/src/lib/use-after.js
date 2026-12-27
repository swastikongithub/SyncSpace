import { useEffect, useState } from 'react';

/** False at first, true once `ms` have passed: what arrives sooner never shows a waiting state. */
export function useAfter(ms) {
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setPassed(true), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return passed;
}
