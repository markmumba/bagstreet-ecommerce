import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CloudOff } from 'lucide-react';
import { useOffline } from '@/lib/connection';
import { isKept } from '@/lib/saved-data';
import { formatRelative } from '@/lib/format';

/** Under the header while the server can't be reached: says how old the figures on this page are. */
export function OfflineNotice() {
  const offline = useOffline();
  const text = useSavedAge(offline);
  if (!offline) return null;
  return (
    <p role="status" className="flex items-center gap-2 border-t border-[var(--color-warning-border)] bg-[var(--color-warning-bg)] px-4 py-2 text-[13px] text-[var(--color-warning-text)]">
      <CloudOff className="size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
      {text}
    </p>
  );
}

function useSavedAge(offline: boolean): string {
  const queryClient = useQueryClient();
  const [text, setText] = useState('No connection');
  useEffect(() => {
    if (!offline) return;
    const update = () => {
      const shown = queryClient.getQueryCache().findAll({ type: 'active' });
      const saved = shown.filter((query) => isKept(query.queryKey) && query.state.data !== undefined).map((query) => query.state.dataUpdatedAt);
      // The oldest, so the page never looks fresher than any part of it.
      setText(saved.length > 0 ? `No connection · Updated ${formatRelative(Math.min(...saved))}` : 'No connection · This page isn’t saved on this device');
    };
    update();
    const stop = queryClient.getQueryCache().subscribe(update);
    const timer = setInterval(update, 30_000);
    return () => { stop(); clearInterval(timer); };
  }, [offline, queryClient]);
  return text;
}
