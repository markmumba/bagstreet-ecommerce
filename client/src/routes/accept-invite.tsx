import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { z } from 'zod';
import { apiClient } from '@/services/api';
import { Button } from '@/components/ui/button';
import { isPhone } from '@/hooks/use-mobile';
import { AuthPage, PasswordField } from '@/components/auth/AuthPage';
import { ErrorNotice } from '@/components/ui/notice';

export const Route = createFileRoute('/accept-invite')({
  validateSearch: z.object({ token: z.string().default('') }),
  component: AcceptInvitePage,
});

function AcceptInvitePage() {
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
      await apiClient.post('/api/auth/accept-invite', { token, password });
      navigate({ to: '/login', search: { activated: '1' } });
    } catch (err: any) {
      setError(err?.message || 'This invite link is invalid or has expired. Ask an admin to send a new invite.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return (
      <AuthPage back title="This link doesn’t work" detail="It may be incomplete. Ask an admin to send you a new invitation.">{null}</AuthPage>
    );
  }

  return (
    <AuthPage title="Welcome to the team" detail="Choose a password to start using your account.">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <PasswordField id="password" name="new-password" label="Password" autoComplete="new-password" placeholder="At least 8 characters" enterKeyHint="next" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus={!isPhone()} />
        <PasswordField id="confirm" name="confirm-password" label="Type it again" autoComplete="new-password" enterKeyHint="go" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        <ErrorNotice>{error}</ErrorNotice>
        <Button type="submit" className="mt-1 w-full" disabled={submitting}>{submitting ? 'Setting up…' : 'Start'}</Button>
      </form>
    </AuthPage>
  );
}
