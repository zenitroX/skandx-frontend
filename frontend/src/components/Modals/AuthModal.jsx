import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { PhoneInput } from '@/components/ui/phone-input';
import { isValidPhoneNumber } from '../../lib/phone';
import { supabase } from '../../lib/supabaseClient';

export default function AuthModal({ isOpen, onClose, initialMode = 'login', onLogin }) {
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError('');
    setInfo('');
    setOauthLoading(false);
    if (!isOpen) {
      setName('');
      setEmail('');
      setPhone('');
      setPassword('');
    }
  }, [initialMode, isOpen]);

  const toAppUser = (sbUser, fallbackName, fallbackPhone) => {
    const fullName = sbUser?.user_metadata?.full_name || fallbackName || sbUser?.email || 'Skandaxis Buyer';
    return {
      id: sbUser?.id || null,
      name: fullName,
      email: sbUser?.email || email,
      avatarUrl: sbUser?.user_metadata?.avatar_url || sbUser?.user_metadata?.picture || '',
      phone: sbUser?.user_metadata?.phone || fallbackPhone || '',
      initials: fullName
        .split(' ')
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase(),
      isLoggedIn: true,
    };
  };

  const handleOAuthLogin = async (provider) => {
    setError('');
    setInfo('');
    if (!supabase) {
      setError('Customer authentication is not configured (missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).');
      return;
    }
    setOauthLoading(true);
    try {
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}${window.location.pathname}`,
        },
      });
      if (oauthErr) throw oauthErr;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OAuth sign-in failed.');
      setOauthLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');

    if (!supabase) {
      setError('Customer authentication is not configured (missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).');
      return;
    }

    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    if (mode === 'register') {
      if (!trimmedName) {
        setError('Please enter your full name.');
        return;
      }
      if (!isValidPhoneNumber(trimmedPhone)) {
        setError('Please enter a valid mobile number.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'reset') {
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim());
        if (resetErr) throw resetErr;
        setInfo('Password reset link sent to your email.');
        return;
      }

      if (mode === 'register') {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: trimmedName, phone: trimmedPhone } },
        });
        if (signUpErr) throw signUpErr;
        if (data.user && data.session) {
          onLogin(toAppUser(data.user, trimmedName, trimmedPhone));
          onClose();
        } else {
          setInfo('Account created. Please check your email to confirm your address before signing in.');
        }
        return;
      }

      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInErr) throw signInErr;
      if (data.user) {
        onLogin(toAppUser(data.user));
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">
            {mode === 'login' ? 'Sign In' : mode === 'register' ? 'Create Buyer Account' : 'Reset Password'}
          </DialogTitle>
          <DialogDescription>
            {mode === 'login'
              ? 'Access saved properties, comparisons, and advisor requests.'
              : mode === 'register'
                ? 'Create an account to save properties and connect with auction advisors.'
                : 'Enter your registered email to receive a password recovery link.'}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div role="alert" className="rounded-md border border-destructive-border bg-destructive-soft px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        )}
        {info && (
          <div className="rounded-md border border-verified-border bg-verified-soft px-3 py-2 text-xs text-verified-foreground">
            {info}
          </div>
        )}

        {mode !== 'reset' && (
          <div className="space-y-3">
            <Button
              type="button"
              variant="outline"
              disabled={loading || oauthLoading}
              onClick={() => handleOAuthLogin('google')}
              className="w-full gap-2"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              {oauthLoading ? 'Redirecting to Google...' : 'Continue with Google'}
            </Button>
            <div className="relative flex items-center py-0.5">
              <div className="grow border-t border-border" />
              <span className="mx-3 shrink text-[11px] uppercase tracking-wider text-muted-foreground">
                or continue with email
              </span>
              <div className="grow border-t border-border" />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-name">Full Name</Label>
              <Input
                id="auth-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                required
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="auth-email">Email Address</Label>
            <Input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </div>

          {mode === 'register' && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-phone">Mobile Number</Label>
              <PhoneInput
                id="auth-phone"
                value={phone}
                onChange={setPhone}
                required
              />
            </div>
          )}

          {mode !== 'reset' && (
            <div className="space-y-1.5">
              <Label htmlFor="auth-password">Password</Label>
              <PasswordInput
                id="auth-password"
                resetKey={`${isOpen}-${mode}`}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                minLength={6}
                required
              />
            </div>
          )}

          <Button type="submit" disabled={loading || oauthLoading} className="w-full">
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                  ? 'Create Account'
                  : 'Send Recovery Link'}
          </Button>

          <div className="flex items-center justify-between pt-1 text-xs">
            {mode === 'login' ? (
              <>
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  className="font-medium text-foreground underline underline-offset-4 hover:text-muted-foreground"
                >
                  Create account
                </button>
                <button
                  type="button"
                  onClick={() => setMode('reset')}
                  className="text-muted-foreground hover:text-foreground"
                >
                  Forgot password?
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setMode('login')}
                className="font-medium text-foreground underline underline-offset-4 hover:text-muted-foreground"
              >
                Back to Sign In
              </button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
