import React, { useState } from 'react';
import { ShieldCheck, KeyRound, ArrowLeft } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
          name: 'Chief Auction Officer',
          email: email.trim().toLowerCase(),
          role: 'SUPER_ADMIN',
        };
        const adminSession = {
          token: data.token,
          name: user.name || 'Chief Auction Officer',
          email: user.email || email,
          role: user.role || 'SUPER_ADMIN',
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

  const handleUseDemoCreds = (role = 'admin') => {
    if (!import.meta.env.DEV) return;
    if (role === 'staff') {
      setEmail('staff@skandx.com');
      setPassword('skandx@staff2026');
    } else {
      setEmail('admin@skandx.com');
      setPassword('skandx@admin2026');
    }
    setError('');
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2.5">
            <span className="font-serif text-xl font-semibold tracking-tight text-foreground">
              skandX
            </span>
            <span className="h-4 w-px bg-border" />
            <span className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              Admin Desk
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-verified-border bg-verified-soft px-2.5 py-0.5 text-[11px] font-medium text-verified">
            <ShieldCheck className="size-3.5" />
            Verified Portal
          </span>
        </div>

        <Card className="w-full border-border bg-card text-card-foreground rounded-xl">
          <CardHeader className="space-y-1.5 border-b border-border pb-4">
            <CardTitle className="font-serif text-2xl font-medium text-foreground">
              Operations Desk Sign In
            </CardTitle>
            <CardDescription className="text-sm text-muted-foreground">
              Sign in as Admin (final approval &amp; publish) or Verification Staff (legal &amp; detail verification).
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5 space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-destructive-border bg-destructive-soft px-3.5 py-2.5 text-xs font-medium text-destructive"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-email">Admin Email</Label>
                <Input
                  id="admin-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@skandx.com"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-password">Password</Label>
                <Input
                  id="admin-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  required
                />
              </div>

              <Button type="submit" disabled={isLoading} className="w-full">
                {isLoading ? 'Authenticating...' : 'Sign in to Operations Desk'}
              </Button>

              {import.meta.env.DEV && (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleUseDemoCreds('admin')}
                    className="w-full text-xs"
                  >
                    <KeyRound className="size-3.5" />
                    Demo Admin
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleUseDemoCreds('staff')}
                    className="w-full text-xs"
                  >
                    <KeyRound className="size-3.5" />
                    Demo Staff
                  </Button>
                </div>
              )}
            </form>

            {onReturnToCustomer && (
              <div className="border-t border-border pt-3.5">
                <button
                  type="button"
                  onClick={onReturnToCustomer}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  <ArrowLeft className="size-3.5" />
                  Return to customer marketplace
                </button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
