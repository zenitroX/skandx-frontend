import React, { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { loginAdminApi } from '../data/api';

export default function AdminLoginView({ onLoginSuccess, onReturnToCustomer }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const data = await loginAdminApi(email.trim(), password);
      if (data && data.status === 'success' && data.token) {
        const user = data.admin || data.user || {
          name: 'Administrator',
          email: email.trim().toLowerCase(),
          role: 'VERIFICATION_OFFICER',
        };
        const adminSession = {
          token: data.token,
          name: user.name || 'Administrator',
          email: user.email || email,
          role: user.role || 'VERIFICATION_OFFICER',
          loginTime: Date.now(),
        };
        sessionStorage.setItem('skandx_admin_session', JSON.stringify(adminSession));
        setIsLoading(false);
        onLoginSuccess(data.token, user);
        return;
      }
      setError('Invalid authentication response from server.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-background text-foreground flex flex-col items-center justify-center px-4 py-8 sm:px-6 overflow-hidden">
      {/* Subtle decorative institutional backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -top-36 left-1/2 -translate-x-1/2 h-80 w-[38rem] rounded-full bg-brand-navy-soft/70 blur-3xl dark:bg-brand-navy-soft/20" />
        <div className="absolute -bottom-32 right-1/4 h-72 w-96 rounded-full bg-brand-beige/70 blur-3xl dark:bg-brand-beige/25" />
      </div>

      <div className="relative z-10 w-full max-w-md space-y-5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-navy-solid text-brand-navy-solid-foreground shadow-xs">
              <span className="material-icons-outlined size-4" aria-hidden="true">account_balance</span>
            </span>
            <span className="font-serif text-xl font-semibold tracking-tight text-foreground whitespace-nowrap">
              skand<span className="text-brand-navy">X</span>
            </span>
            <span className="h-4 w-px shrink-0 bg-border" aria-hidden="true" />
            <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground whitespace-nowrap">
              Admin Desk
            </span>
          </div>
          <Badge variant="verified" className="shrink-0 gap-1 whitespace-nowrap px-2 py-0.5 text-[10px] sm:text-[11px] font-medium">
            <span className="material-icons-outlined size-3.5" aria-hidden="true">verified_user</span>
            Verified Portal
          </Badge>
        </div>

        <Card className="w-full overflow-hidden rounded-xl border-border bg-card py-0 gap-0 text-card-foreground shadow-[var(--shadow-card)]">
          <div className="h-1 w-full bg-brand-navy-solid" aria-hidden="true" />

          <CardHeader className="space-y-1.5 border-b border-border bg-card-subtle/60 px-5 sm:px-6 py-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-foreground">
              Operations Authentication
            </p>
            <CardTitle className="font-serif text-2xl font-medium tracking-tight text-foreground">
              Operations Desk Sign In
            </CardTitle>
            <CardDescription className="text-sm leading-relaxed text-muted-foreground">
              Sign in as Admin (final approval &amp; publish) or Verification Staff (legal &amp; detail verification).
            </CardDescription>
          </CardHeader>

          <CardContent className="p-6 space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-destructive-border bg-destructive-soft px-3.5 py-2.5 text-xs font-medium text-destructive-soft-foreground"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-email" className="text-xs font-medium text-foreground">
                  Admin Email
                </Label>
                <Input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-password" className="text-xs font-medium text-foreground">
                  Password
                </Label>
                <PasswordInput
                  id="admin-password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                />
              </div>

              <Button type="submit" disabled={isLoading} className="w-full h-10 font-medium">
                {isLoading ? 'Authenticating...' : 'Sign in to Operations Desk'}
              </Button>

            </form>
          </CardContent>

          {onReturnToCustomer && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-card-subtle/60 px-4 sm:px-6 py-3.5">
              <button
                type="button"
                onClick={onReturnToCustomer}
                className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs font-medium text-muted-foreground transition-colors hover:text-brand-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
              >
                <span className="material-icons-outlined size-3.5 shrink-0" aria-hidden="true">arrow_back</span>
                Return to customer marketplace
              </button>
              <span className="whitespace-nowrap text-[11px] font-medium text-muted-foreground">
                SARFAESI Ops
              </span>
            </div>
          )}
        </Card>

        <p className="text-center text-[11px] text-muted-foreground">
          Skandaxis Institutional Auction Desk · Role-based session control
        </p>
      </div>
    </div>
  );
}
