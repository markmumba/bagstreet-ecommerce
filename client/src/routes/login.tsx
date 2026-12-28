import { createFileRoute, useNavigate, Link } from '@tanstack/react-router';
import { useState, useEffect } from 'react';
import { z } from 'zod';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { isPhone } from '@/hooks/use-mobile';
import { AuthNotice, AuthPage, EmailField, PasswordField } from '@/components/auth/AuthPage';
import { ErrorNotice } from '@/components/ui/notice';
import { USER_ROLE } from 'shared';

export const Route = createFileRoute('/login')({
  validateSearch: z.object({
    activated: z.coerce.string().optional(),
    reset: z.coerce.string().optional(),
  }),
  component: LoginPage,
});

function LoginPage() {
  const { login, isAuthenticated, isLoading, user } = useAuth();
  const navigate = useNavigate();
  const { activated, reset } = Route.useSearch();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate({ to: user?.role === USER_ROLE.MANAGER ? '/orders' : '/dashboard' });
    }
  }, [isLoading, isAuthenticated, navigate, user?.role]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const authUser = await login(email, password);
      navigate({ to: authUser.role === USER_ROLE.MANAGER ? '/orders' : '/dashboard' });
    } catch (err: any) {
      setError(err?.message || 'Check your email and password, then try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <div role="status" aria-label="Loading" className="h-8 w-8 animate-spin rounded-full border-4 border-solid border-primary border-r-transparent" />
      </div>
    );
  }

  return (
    <AuthPage title="Sign in" detail="Use the email and password for your staff account.">
      {activated && <AuthNotice>Your account is ready. Sign in to start.</AuthNotice>}
      {reset && <AuthNotice>Your password is changed. Sign in with the new one.</AuthNotice>}
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <EmailField value={email} onChange={(e) => setEmail(e.target.value)} enterKeyHint="next" autoFocus={!isPhone()} />
        <PasswordField id="password" label="Password" autoComplete="current-password" enterKeyHint="go" value={password} onChange={(e) => setPassword(e.target.value)} />
        <ErrorNotice>{error}</ErrorNotice>
        <Button type="submit" className="mt-1 w-full" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</Button>
        <Link to="/forgot-password" className="flex min-h-11 items-center justify-center text-sm font-medium text-primary md:min-h-0">Forgot password?</Link>
      </form>
    </AuthPage>
  );
}
