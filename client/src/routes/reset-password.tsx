import { createFileRoute, useNavigate, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { z } from 'zod';
import { apiClient } from '@/services/api';
import { Button } from '@/components/ui/button';
import { isPhone } from '@/hooks/use-mobile';
import { AuthPage, PasswordField } from '@/components/auth/AuthPage';
import { ErrorNotice } from '@/components/ui/notice';

export const Route = createFileRoute('/reset-password')({
  validateSearch: z.object({ token: z.string().default('') }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { token } = Route.useSearch();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirm) {
      setError('The passwords don’t match. Type the same password in both fields.');
      return;
    }
    if (password.length < 8) {
      setError('Use a password of at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post('/api/auth/reset-password', { token, password });
      navigate({ to: '/login', search: { reset: '1' } });
    } catch (err: any) {
      setError(err?.message || 'This reset link is invalid or has expired. Request a new one from the sign-in page.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return (
      <AuthPage back title="This link doesn’t work" detail="It may be incomplete. Ask for a new one and use the latest email.">
        <Button asChild className="w-full"><Link to="/forgot-password">Send a new link</Link></Button>
      </AuthPage>
    );
  }

  return (
    <AuthPage back title="New password" detail="Choose a new password for your account.">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <PasswordField id="password" name="new-password" label="New password" autoComplete="new-password" placeholder="At least 8 characters" enterKeyHint="next" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus={!isPhone()} />
        <PasswordField id="confirm" name="confirm-password" label="Type it again" autoComplete="new-password" enterKeyHint="go" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        <ErrorNotice>{error}</ErrorNotice>
        <Button type="submit" className="mt-1 w-full" disabled={submitting}>{submitting ? 'Saving…' : 'Save new password'}</Button>
      </form>
    </AuthPage>
  );
}
