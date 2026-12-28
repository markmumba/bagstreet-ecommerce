import { useSyncExternalStore } from 'react';

const PHONE = '(max-width: 767px)';

function subscribe(onChange: () => void) {
  const query = window.matchMedia(PHONE);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** For one-off checks; components that change with the width use the hook below. */
export const isPhone = () => window.matchMedia(PHONE).matches;

/** True below 768px, where the admin uses its phone layout. Correct on the first render. */
export function useIsMobile() {
  return useSyncExternalStore(subscribe, isPhone);
}
