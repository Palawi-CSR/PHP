import { useEffect, useState } from 'react';

/** True below Tailwind's `sm` breakpoint (640px): phones, where charts need a compact layout. */
export const useIsMobile = (query = '(max-width: 639px)') => {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
};
