import { useSyncExternalStore } from 'react';

const PHONE = '(max-width: 767px)';

function subscribe(onChange: () => void) {
  const query = window.matchMedia(PHONE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** True below 768px, where the admin uses its phone layout. Correct on the first render. */
export function useIsMobile() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(PHONE).matches);
}
