import { cn } from '@/lib/utils';

/** How a switch looks. For a row that is itself the switch; otherwise use Switch. */
export function SwitchTrack({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={cn('block h-[30px] w-[50px] shrink-0 rounded-full p-0.5 transition-colors', on ? 'bg-[oklch(0.65_0.17_148)]' : 'bg-[var(--color-border-strong)]')}>
      <span className={cn('ui-toggle-thumb block size-[26px] rounded-full bg-white shadow-sm', on && 'translate-x-5')} />
    </span>
  );
}

export function Switch({ on, onChange, labelledBy, describedBy, disabled }: { on: boolean; onChange: (on: boolean) => void; labelledBy: string; describedBy?: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-labelledby={labelledBy} aria-describedby={describedBy} disabled={disabled} onClick={() => onChange(!on)}
      // The invisible edge makes it 44px high for a finger.
      className="relative shrink-0 rounded-full before:absolute before:-inset-2 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50">
      <SwitchTrack on={on} />
    </button>
  );
}
