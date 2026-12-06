import React, { useState, useEffect } from 'react';
import {
  Menu,
  PhoneCall,
  ShieldCheck,
  User,
  LogOut,
  ChevronDown,
  Bookmark,
  Clock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { COMMON_CONTENT } from '../content/common';
import { scrollMainToTop } from '../data/propertiesData';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatHeaderClock(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mmm = MONTHS[date.getMonth()];
  const yyyy = date.getFullYear();
  const hours24 = date.getHours();
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hh = String(hours24 % 12 || 12).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${dd}-${mmm}-${yyyy} ${hh}:${min}:${ss} ${period}`;
}

function HeaderClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums font-medium text-foreground/85">
      <Clock className="size-3.5 text-muted-foreground" />
      {formatHeaderClock(now)}
    </span>
  );
}

function GoogleIcon({ className = 'size-3.5 shrink-0' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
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
  );
}

function UserAvatar({ avatarUrl, initials, sizeClass = 'size-6', textClass = 'text-[10px]' }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full object-cover border border-border/60`}
      />
    );
  }

  return (
    <div
      className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-full bg-secondary ${textClass} font-semibold text-foreground`}
    >
      {initials || 'US'}
    </div>
  );
}

export default function Header({
  activePage,
  setActivePage,
  user,
  onOpenAuth,
  onGoogleSignIn,
  onOpenProfile,
  onLogout,
  viewMode,
  onSetViewMode,
  isAdminPortal = false,
  showDevSwitcher = true,
}) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [language, setLanguage] = useState('English');

  useEffect(() => {
    const mainEl = document.getElementById('main');
    const onScroll = () => {
      const y = mainEl ? mainEl.scrollTop : window.scrollY;
      setScrolled(y > 4);
    };
    mainEl?.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      mainEl?.removeEventListener('scroll', onScroll);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  const customerNavItems = COMMON_CONTENT.nav.customerLinks;

  const go = (id) => {
    if (!isAdminPortal) {
      onSetViewMode('customer');
      setActivePage(id);
    }
    setMobileOpen(false);
    scrollMainToTop();
  };

  if (isAdminPortal) {
    return (
      <header
        className={`absolute top-0 inset-x-0 z-40 bg-glass-surface backdrop-blur-md backdrop-saturate-150 transition-all ${
          scrolled ? 'border-b border-border/80' : 'border-b border-border/40'
        }`}
      >
        <div className="flex h-12 w-full items-center justify-between gap-4 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => go('verification')}
            className="flex items-baseline gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md px-1"
          >
            <span className="font-serif text-2xl font-semibold tracking-tight text-foreground">
              {COMMON_CONTENT.brand.name}
            </span>
            <span className="hidden sm:inline-block border-l border-border pl-2.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {adminSession?.role && adminSession.role !== 'SUPER_ADMIN'
                ? 'Staff Verification Desk'
                : COMMON_CONTENT.brand.adminTitle}
            </span>
          </button>

          <div className="hidden sm:flex items-center gap-3 ml-auto text-xs text-muted-foreground">
            <HeaderClock />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-foreground/85 hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span>{language}</span>
                  <ChevronDown className="size-3.5 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-32">
                {COMMON_CONTENT.nav.languages.map((lang) => (
                  <DropdownMenuItem key={lang} onClick={() => setLanguage(lang)}>
                    {lang}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header
      className={`absolute top-0 inset-x-0 z-40 bg-glass-surface backdrop-blur-md backdrop-saturate-150 transition-all ${
        scrolled ? 'border-b border-border/80' : 'border-b border-border/40'
      }`}
    >
      <div className="flex h-12 w-full items-center justify-between gap-4 px-4 sm:px-6">
        {/* Wordmark */}
        <button
          type="button"
          onClick={() => go('home')}
          className="flex items-baseline gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md px-1"
          aria-label="SKANDX home"
        >
          <span className="font-serif text-2xl font-semibold tracking-tight text-foreground">
            {COMMON_CONTENT.brand.name}
          </span>
        </button>

        {/* Primary Nav */}
        <nav className="hidden md:flex items-center gap-1 ml-auto" aria-label="Primary navigation">
          {customerNavItems.map((item) => {
            const isActive =
              viewMode === 'customer' &&
              (activePage === item.id ||
                (item.id === 'auctions' && activePage === 'properties'));
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                  isActive
                    ? 'font-bold text-foreground'
                    : 'font-medium text-muted-foreground hover:text-foreground'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {showDevSwitcher && (
            <div className="hidden lg:flex items-center rounded-md border border-border bg-secondary/60 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => onSetViewMode('customer')}
                className={`rounded px-2 py-1 font-medium transition-colors ${
                  viewMode === 'customer'
                    ? 'bg-card text-foreground border border-border'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Buyer
              </button>
              <button
                type="button"
                onClick={() => onSetViewMode('admin')}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors ${
                  viewMode === 'admin'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <ShieldCheck className="size-3" />
                Admin
              </button>
            </div>
          )}

          {/* Account / Auth */}
          {user && user.isLoggedIn ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="hidden sm:inline-flex gap-2 pl-1.5 pr-2.5">
                  <UserAvatar
                    avatarUrl={user.avatarUrl}
                    initials={user.initials || (user.name || 'US').slice(0, 2).toUpperCase()}
                    sizeClass="size-6"
                  />
                  <span className="max-w-28 truncate">{user.name}</span>
                  <ChevronDown className="size-3.5 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60 rounded-xl p-1.5">
                <div className="flex items-center gap-3 px-2.5 py-2">
                  <UserAvatar
                    avatarUrl={user.avatarUrl}
                    initials={user.initials || (user.name || 'US').slice(0, 2).toUpperCase()}
                    sizeClass="size-9"
                    textClass="text-xs"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">{user.name}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {user.email || `@${(user.name || 'bidder').toLowerCase().replace(/\s+/g, '')}`}
                    </p>
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => (onOpenProfile ? onOpenProfile() : go('dashboard'))}
                  className="gap-2.5 rounded-lg py-2"
                >
                  <User className="size-4 text-muted-foreground" />
                  <span>Profile</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => go('dashboard')} className="gap-2.5 rounded-lg py-2">
                  <Bookmark className="size-4 text-muted-foreground" />
                  <span>Saved &amp; Watchlist</span>
                </DropdownMenuItem>
                {onLogout && (
                  <DropdownMenuItem onClick={onLogout} className="gap-2.5 rounded-lg py-2">
                    <LogOut className="size-4 text-muted-foreground" />
                    <span>Log out</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="hidden sm:flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={() => (onGoogleSignIn ? onGoogleSignIn() : onOpenAuth('login'))}
                className="gap-2"
              >
                <GoogleIcon />
                <span>Continue with Google</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpenAuth('login')}
                className="text-muted-foreground hover:text-foreground"
              >
                Sign in
              </Button>
            </div>
          )}

          {/* Live Clock & Language */}
          <div className="hidden xl:flex items-center gap-3 border-l border-border/70 pl-3 text-xs text-muted-foreground">
            <HeaderClock />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-foreground/85 hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span>{language}</span>
                  <ChevronDown className="size-3.5 text-muted-foreground" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-32">
                {COMMON_CONTENT.nav.languages.map((lang) => (
                  <DropdownMenuItem key={lang} onClick={() => setLanguage(lang)}>
                    {lang}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Mobile Drawer */}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="md:hidden"
                aria-label="Toggle navigation menu"
              >
                <Menu className="size-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetHeader>
                <SheetTitle className="font-serif text-xl font-semibold text-left">
                  SKANDX
                </SheetTitle>
              </SheetHeader>
              <div className="mt-6 flex flex-col gap-1">
                {customerNavItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => go(item.id)}
                    className={`rounded-md px-3 py-2 text-left text-sm font-medium ${
                      activePage === item.id
                        ? 'bg-secondary text-foreground'
                        : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => go('dashboard')}
                  className={`rounded-md px-3 py-2 text-left text-sm font-medium ${
                    activePage === 'dashboard'
                      ? 'bg-secondary text-foreground'
                      : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                  }`}
                >
                  Saved Properties
                </button>
              </div>

              <div className="mt-6 border-t border-border pt-4 flex flex-col gap-2">
                {user?.isLoggedIn ? (
                  <>
                    <div className="flex items-center gap-2.5 px-1 py-1.5">
                      <UserAvatar
                        avatarUrl={user.avatarUrl}
                        initials={user.initials || (user.name || 'US').slice(0, 2).toUpperCase()}
                        sizeClass="size-8"
                        textClass="text-xs"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{user.name}</p>
                        {user.email && (
                          <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                        )}
                      </div>
                    </div>
                    {onLogout && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { setMobileOpen(false); onLogout(); }}
                        className="justify-start gap-2"
                      >
                        <LogOut className="size-3.5" />
                        Log out
                      </Button>
                    )}
                  </>
                ) : (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setMobileOpen(false);
                        if (onGoogleSignIn) onGoogleSignIn();
                        else onOpenAuth('login');
                      }}
                      className="gap-2"
                    >
                      <GoogleIcon />
                      <span>Continue with Google</span>
                    </Button>
                    <Button variant="ghost" onClick={() => { setMobileOpen(false); onOpenAuth('login'); }}>
                      Sign in / Register
                    </Button>
                  </>
                )}
                {showDevSwitcher && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setMobileOpen(false);
                      onSetViewMode(viewMode === 'admin' ? 'customer' : 'admin');
                    }}
                    className="mt-2 justify-start text-xs text-muted-foreground"
                  >
                    <ShieldCheck className="size-3.5" />
                    Switch to {viewMode === 'admin' ? 'Buyer Portal' : 'Admin Desk'}
                  </Button>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
