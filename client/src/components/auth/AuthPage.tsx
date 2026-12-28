import { useState, type ComponentProps, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { isPhone } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

/** Pages before signing in: a screen of their own on phones, a card in the middle on computers. */
export function AuthPage({ title, detail, back = false, children }: { title: string; detail: string; back?: boolean; children: ReactNode }) {
  return (
    <main
      className="auth-page flex min-h-dvh flex-col bg-background md:items-center md:justify-center md:bg-muted/40 md:px-4"
      // On phones, sending the form puts the keyboard away: it hides the button and any error.
      onSubmit={() => { if (isPhone() && document.activeElement instanceof HTMLElement) document.activeElement.blur(); }}
    >
      <div className={cn('flex shrink-0 items-center px-2 md:hidden', back ? 'h-14' : 'h-2')}>
        {back && (
          <Link to="/login" aria-label="Back to sign in" className="flex size-11 items-center justify-center rounded-full active:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
            <ArrowLeft className="size-5" />
          </Link>
        )}
      </div>
      <div className="w-full px-6 pb-8 max-md:mx-auto max-md:max-w-md md:max-w-sm md:px-0">
        <div className="mb-5 flex items-center gap-3 md:mb-8 md:flex-col md:gap-2">
          <img src="/icon-192.png" alt="" width={48} height={48} className="size-12 rounded-xl" />
          <div className="md:text-center">
            <p className="text-lg font-semibold leading-tight md:text-2xl md:font-bold md:tracking-tight">Bagstreet</p>
            <p className="text-sm text-muted-foreground">Admin</p>
          </div>
        </div>
        <div className="md:rounded-xl md:border md:bg-card md:p-6 md:shadow-sm">
          <h1 className="auth-title font-semibold tracking-tight">{title}</h1>
          <p className="mb-5 mt-1 text-sm md:mb-6 text-muted-foreground">{detail}</p>
          {children}
          {back && <Link to="/login" className="mt-4 block text-center text-sm text-muted-foreground hover:text-foreground max-md:hidden">Back to sign in</Link>}
        </div>
      </div>
    </main>
  );
}

export function AuthNotice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="mb-4 rounded-xl border border-[var(--color-success-border)] bg-[var(--color-success-bg)] px-4 py-3 text-sm text-[var(--color-success-text)]">
      {children}
    </p>
  );
}

export function EmailField(props: ComponentProps<typeof Input>) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="email">Email</Label>
      <Input id="email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" required {...props} />
    </div>
  );
}

/** A password with a button to show what was typed. */
export function PasswordField({ id, label, ...props }: { id: string; label: string } & ComponentProps<typeof Input>) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input id={id} name={id} type={shown ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} required {...props} className="pr-12" />
        <button type="button" aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
          <Icon className="size-5" />
        </button>
      </div>
    </div>
  );
}
