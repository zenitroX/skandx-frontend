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

  const handleUseDemoCreds = () => {
    if (!import.meta.env.DEV) return;
    setEmail('admin@skandx.com');
    setPassword('skandx@admin2026');
    setError('');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <Card className="w-full max-w-md border-slate-800 bg-slate-900 text-slate-100 shadow-none rounded-lg">
        <CardHeader className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
            <ShieldCheck className="size-4 text-emerald-400" />
            <span>SKANDX Verification Desk</span>
          </div>
          <CardTitle className="font-serif text-2xl font-medium text-white">
            Admin Sign In
          </CardTitle>
          <CardDescription className="text-slate-400">
            Authenticate to review scraped SARFAESI notices, manage buyer leads, and trigger crawlers.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-900/60 bg-red-950/60 px-3 py-2 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="admin-email" className="text-slate-300">
                Admin Email
              </Label>
              <Input
                id="admin-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@skandx.com"
                required
                className="border-slate-700 bg-slate-950 text-white placeholder:text-slate-500"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-password" className="text-slate-300">
                Password
              </Label>
              <Input
                id="admin-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="border-slate-700 bg-slate-950 text-white placeholder:text-slate-500"
              />
            </div>

            <Button
              type="submit"
              disabled={isLoading}
              className="w-full bg-white text-slate-950 hover:bg-slate-200"
            >
              {isLoading ? 'Authenticating...' : 'Sign in to Admin Desk'}
            </Button>

            {import.meta.env.DEV && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleUseDemoCreds}
                className="w-full text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              >
                <KeyRound className="size-3.5" />
                Autofill demo credentials (dev)
              </Button>
            )}
          </form>

          {onReturnToCustomer && (
            <div className="border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={onReturnToCustomer}
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200"
              >
                <ArrowLeft className="size-3.5" />
                Return to customer marketplace
              </button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
