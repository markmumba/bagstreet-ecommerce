import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { apiClient } from '@/services/api';
import { Button } from '@/components/ui/button';
import { isPhone } from '@/hooks/use-mobile';
import { AuthNotice, AuthPage, EmailField } from '@/components/auth/AuthPage';
import { ErrorNotice } from '@/components/ui/notice';

export const Route = createFileRoute('/forgot-password')({
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.post('/api/auth/forgot-password', { email });
      setSubmitted(true);
    } catch (err: any) {
      setError(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthPage back title="Forgot password" detail="Enter your email and we’ll send you a link to set a new one.">
      {submitted ? <AuthNotice>If that email has an account, the link is on its way. Check your inbox.</AuthNotice> : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <EmailField value={email} onChange={(e) => setEmail(e.target.value)} enterKeyHint="send" autoFocus={!isPhone()} disabled={submitting} />
          <ErrorNotice>{error}</ErrorNotice>
          <Button type="submit" className="mt-1 w-full" disabled={submitting}>{submitting ? 'Sending…' : 'Send the link'}</Button>
        </form>
      )}
    </AuthPage>
  );
}
