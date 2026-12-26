import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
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
import ThemeToggle from './ThemeToggle';
import { useLanguage } from '@/hooks/useLanguage';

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

let clockLottiePromise = null;
function preloadClockLottie() {
  if (!clockLottiePromise) {
    clockLottiePromise = Promise.all([
      import('lottie-web/build/player/lottie_light'),
      import('../assets/clock-lottie.json'),
    ]).catch(() => {
      clockLottiePromise = null;
      return null;
    });
  }
  return clockLottiePromise;
}

function HeaderClockLottie() {
  const containerRef = useRef(null);
  const [lottieReady, setLottieReady] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let cancelled = false;
    let anim = null;
    const motionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const syncPlayback = () => {
      if (!anim) return;
      if (motionQuery?.matches) {
        anim.loop = false;
        anim.goToAndStop(0, true);
        return;
      }
      anim.loop = true;
      if (document.hidden) {
        anim.pause();
      } else {
        anim.play();
      }
    };

    document.addEventListener('visibilitychange', syncPlayback);
    if (motionQuery) {
      if (typeof motionQuery.addEventListener === 'function') {
        motionQuery.addEventListener('change', syncPlayback);
      } else if (typeof motionQuery.addListener === 'function') {
        motionQuery.addListener(syncPlayback);
      }
    }

    preloadClockLottie().then((mods) => {
      if (cancelled || !mods || !containerRef.current) return;
      const [lottieMod, dataMod] = mods;
      const lottie = lottieMod.default || lottieMod;
      const animationData = dataMod.default || dataMod;
      if (!lottie || !animationData) return;

      container.innerHTML = '';
      anim = lottie.loadAnimation({
        container,
        renderer: 'svg',
        loop: true,
        autoplay: false,
        animationData,
        rendererSettings: {
          preserveAspectRatio: 'xMidYMid meet',
        },
      });

      setLottieReady(true);
      syncPlayback();
    });

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', syncPlayback);
      if (motionQuery) {
        if (typeof motionQuery.removeEventListener === 'function') {
          motionQuery.removeEventListener('change', syncPlayback);
        } else if (typeof motionQuery.removeListener === 'function') {
          motionQuery.removeListener(syncPlayback);
        }
      }
      if (anim) {
        anim.destroy();
        anim = null;
      }
      container.innerHTML = '';
    };
  }, []);

  return (
    <span className="relative inline-flex size-[22px] shrink-0 items-center justify-center" aria-hidden="true">
      <span
        ref={containerRef}
        className={`pointer-events-none block size-full scale-[1.3] [&>svg]:block [&>svg]:h-full [&>svg]:w-full transition-opacity duration-150 ${
          lottieReady ? 'opacity-100' : 'opacity-0'
        }`}
      />
      {!lottieReady && (
        <span
          className="material-icons-outlined absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-3.5 text-muted-foreground"
          aria-hidden="true"
        >
          schedule
        </span>
      )}
    </span>
  );
}

function HeaderClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums text-sm font-medium text-foreground/85">
      <HeaderClockLottie />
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

const FLUID_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const LIQUID_LEAD_SPRING = { stiffness: 420, damping: 24 };
const LIQUID_TAIL_SPRING = { stiffness: 170, damping: 19 };

function stepSpring(x, v, target, stiffness, damping, dt) {
  const accel = (target - x) * stiffness - v * damping;
  const nextV = v + accel * dt;
  const nextX = x + nextV * dt;
  return [nextX, nextV];
}

function useRectObserver(containerRef, measure, onCleanup) {
  useLayoutEffect(() => {
    measure(true);
  }, [measure]);

  useEffect(() => {
    const container = containerRef.current;
    const ro =
      typeof ResizeObserver !== 'undefined' && container
        ? new ResizeObserver(() => measure(false))
        : null;
    if (container && ro) ro.observe(container);

    const onResize = () => measure(false);
    window.addEventListener('resize', onResize, { passive: true });
    let mounted = true;
    document.fonts?.ready?.then(() => {
      if (mounted) measure(false);
    });
    return () => {
      mounted = false;
      onCleanup?.();
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [containerRef, measure, onCleanup]);
}

function useLiquidUnderline(containerRef, targetKey, getElement) {
  const barRef = useRef(null);
  const [visible, setVisible] = useState(false);

  const physRef = useRef({
    initialized: false,
    left: 0,
    right: 0,
    vLeft: 0,
    vRight: 0,
    targetLeft: 0,
    targetRight: 0,
    y: 0,
    movingRight: true,
    rafId: 0,
    lastTime: 0,
  });

  const applyBarStyles = useCallback((left, right, y, targetWidth) => {
    const el = barRef.current;
    if (!el) return;
    const width = Math.max(4, right - left);
    const stretchRatio = targetWidth > 0 ? width / targetWidth : 1;
    // Slight volume-conserving thickness ripple while flowing between nav items
    const scaleY = Math.min(1.12, Math.max(0.72, Math.pow(stretchRatio, -0.35)));
    el.style.transform = `translate3d(${left.toFixed(2)}px, ${y.toFixed(1)}px, 0) scaleY(${scaleY.toFixed(3)})`;
    el.style.width = `${width.toFixed(2)}px`;
  }, []);

  const stopLoop = useCallback(() => {
    const p = physRef.current;
    if (p.rafId) {
      cancelAnimationFrame(p.rafId);
      p.rafId = 0;
    }
  }, []);

  const startLoop = useCallback(() => {
    const p = physRef.current;
    if (p.rafId) return;
    p.lastTime = performance.now();

    const tick = (now) => {
      const frameDt = Math.min(0.05, Math.max(0.001, (now - p.lastTime) / 1000));
      p.lastTime = now;

      const leftCfg = p.movingRight ? LIQUID_TAIL_SPRING : LIQUID_LEAD_SPRING;
      const rightCfg = p.movingRight ? LIQUID_LEAD_SPRING : LIQUID_TAIL_SPRING;

      let remaining = frameDt;
      while (remaining > 0.0001) {
        const dt = Math.min(remaining, 1 / 120);
        [p.left, p.vLeft] = stepSpring(p.left, p.vLeft, p.targetLeft, leftCfg.stiffness, leftCfg.damping, dt);
        [p.right, p.vRight] = stepSpring(p.right, p.vRight, p.targetRight, rightCfg.stiffness, rightCfg.damping, dt);
        remaining -= dt;
      }

      const settled =
        Math.abs(p.targetLeft - p.left) < 0.08 &&
        Math.abs(p.targetRight - p.right) < 0.08 &&
        Math.abs(p.vLeft) < 0.4 &&
        Math.abs(p.vRight) < 0.4;

      if (settled) {
        p.left = p.targetLeft;
        p.right = p.targetRight;
        p.vLeft = 0;
        p.vRight = 0;
        p.rafId = 0;
        applyBarStyles(p.left, p.right, p.y, p.targetRight - p.targetLeft);
        return;
      }

      applyBarStyles(p.left, p.right, p.y, p.targetRight - p.targetLeft);
      p.rafId = requestAnimationFrame(tick);
    };

    p.rafId = requestAnimationFrame(tick);
  }, [applyBarStyles]);

  const measure = useCallback(
    (allowAnimate = true) => {
      const p = physRef.current;
      const container = containerRef.current;
      const target = targetKey != null ? getElement(targetKey) : null;
      if (!container || !target) {
        stopLoop();
        p.initialized = false;
        p.vLeft = 0;
        p.vRight = 0;
        setVisible(false);
        return;
      }

      const cRect = container.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      if (cRect.width === 0 || tRect.width === 0) return;

      const nextLeft = Math.round((tRect.left - cRect.left) * 10) / 10;
      const nextRight = Math.round((tRect.right - cRect.left) * 10) / 10;
      const nextY = Math.round((tRect.bottom - cRect.top + 1.5) * 10) / 10;
      const reducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (!allowAnimate || !p.initialized || reducedMotion) {
        stopLoop();
        p.left = nextLeft;
        p.right = nextRight;
        p.vLeft = 0;
        p.vRight = 0;
        p.targetLeft = nextLeft;
        p.targetRight = nextRight;
        p.y = nextY;
        p.initialized = true;
        applyBarStyles(p.left, p.right, p.y, nextRight - nextLeft);
        setVisible(true);
        return;
      }

      const curCenter = (p.left + p.right) / 2;
      const nextCenter = (nextLeft + nextRight) / 2;
      p.movingRight = nextCenter >= curCenter;
      p.targetLeft = nextLeft;
      p.targetRight = nextRight;
      p.y = nextY;
      setVisible(true);
      startLoop();
    },
    [containerRef, targetKey, getElement, applyBarStyles, startLoop, stopLoop]
  );

  useRectObserver(containerRef, measure, stopLoop);

  return { barRef, visible };
}

function useGlidingRect(containerRef, targetKey, getElement) {
  const [state, setState] = useState({
    rect: null,
    visible: false,
    animatePosition: false,
  });

  const measure = useCallback(
    (allowAnimate = true) => {
      const container = containerRef.current;
      const target = targetKey != null ? getElement(targetKey) : null;
      if (!container || !target) {
        setState((prev) =>
          prev.visible ? { ...prev, visible: false, animatePosition: false } : prev
        );
        return;
      }

      const cRect = container.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      if (cRect.width === 0 || tRect.width === 0) return;

      const nextRect = {
        left: Math.round((tRect.left - cRect.left) * 10) / 10,
        top: Math.round((tRect.top - cRect.top) * 10) / 10,
        bottomOffset: Math.round((tRect.bottom - cRect.top) * 10) / 10,
        width: Math.round(tRect.width * 10) / 10,
        height: Math.round(tRect.height * 10) / 10,
      };

      setState((prev) => ({
        rect: nextRect,
        visible: true,
        animatePosition: Boolean(allowAnimate && prev.visible && prev.rect),
      }));
    },
    [containerRef, targetKey, getElement]
  );

  useRectObserver(containerRef, measure);

  return state;
}

function CustomerPrimaryNav({ items, activePage, viewMode, onSelect }) {
  const navRef = useRef(null);
  const labelRefs = useRef({});

  const activeItem =
    viewMode === 'customer'
      ? items.find(
          (item) =>
            activePage === item.id ||
            (item.id === 'auctions' && activePage === 'properties')
        )
      : null;
  const activeId = activeItem ? activeItem.id : null;

  const getLabelEl = useCallback((id) => labelRefs.current[id] || null, []);

  const activeBar = useLiquidUnderline(navRef, activeId, getLabelEl);

  return (
    <nav
      ref={navRef}
      className="relative hidden md:flex items-center gap-1 ml-auto"
      aria-label="Primary navigation"
    >
      {/* Dual-edge spring liquid active underline */}
      <span
        ref={activeBar.barRef}
        aria-hidden="true"
        className={`pointer-events-none absolute left-0 top-0 z-20 h-[3px] origin-center rounded-full bg-brand-amber will-change-transform transition-opacity duration-200 ${
          activeBar.visible ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {items.map((item) => {
        const isActive = activeId === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`group relative z-10 rounded-full px-3 py-1.5 text-sm transition-[color,transform] duration-300 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              isActive
                ? 'text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <span
              ref={(el) => {
                if (el) labelRefs.current[item.id] = el;
                else delete labelRefs.current[item.id];
              }}
              className={`relative inline-grid ${
                isActive
                  ? ''
                  : // Hover/focus underline grows from the centre; the active page keeps the spring bar.
                    'before:pointer-events-none before:absolute before:inset-x-0 before:-bottom-[4.5px] before:h-[3px] before:origin-center before:scale-x-0 before:rounded-full before:bg-brand-amber/70 before:transition-transform before:duration-300 before:ease-out group-hover:before:scale-x-100 group-focus-visible:before:scale-x-100 motion-reduce:before:transition-none'
              }`}
            >
              {/* Reserve bold width so active state switches never shift adjacent nav items */}
              <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-bold select-none">
                {item.label}
              </span>
              <span
                className={`col-start-1 row-start-1 transition-colors duration-300 ${
                  isActive ? 'font-bold text-foreground' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </span>
          </button>
        );
      })}
    </nav>
  );
}

function ViewModeSwitcher({ viewMode, onSetViewMode }) {
  const containerRef = useRef(null);
  const btnRefs = useRef({});
  const getEl = useCallback((mode) => btnRefs.current[mode] || null, []);
  const thumb = useGlidingRect(containerRef, viewMode, getEl);

  return (
    <div
      ref={containerRef}
      className="relative hidden lg:flex items-center rounded-md bg-secondary/70 p-0.5 text-xs dark:bg-secondary/80"
    >
      {thumb.rect && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 z-0 will-change-[transform,width]"
          style={{
            transform: `translate3d(${thumb.rect.left}px, ${thumb.rect.top}px, 0)`,
            width: `${thumb.rect.width}px`,
            height: `${thumb.rect.height}px`,
            transition: thumb.animatePosition
              ? `transform 320ms ${FLUID_EASE}, width 320ms ${FLUID_EASE}, background-color 280ms ease`
              : 'none',
          }}
        >
          <span
            className={`block size-full rounded shadow-xs transition-colors duration-300 ${
              viewMode === 'admin' ? 'bg-primary' : 'bg-card'
            }`}
          />
        </span>
      )}
      <button
        ref={(el) => {
          if (el) btnRefs.current.customer = el;
          else delete btnRefs.current.customer;
        }}
        type="button"
        onClick={() => onSetViewMode('customer')}
        aria-pressed={viewMode === 'customer'}
        className={`relative z-10 rounded px-2 py-1 font-medium transition-colors duration-300 active:scale-[0.97] ${
          viewMode === 'customer'
            ? 'text-foreground'
            : 'text-muted-foreground hover:text-foreground'
        }`}
      >
        Buyer
      </button>
      <button
        ref={(el) => {
          if (el) btnRefs.current.admin = el;
          else delete btnRefs.current.admin;
        }}
        type="button"
        onClick={() => onSetViewMode('admin')}
        aria-pressed={viewMode === 'admin'}
        className={`relative z-10 inline-flex items-center gap-1 rounded px-2 py-1 font-medium transition-colors duration-300 active:scale-[0.97] ${
          viewMode === 'admin'
            ? 'text-primary-foreground'
            : 'text-muted-foreground hover:text-foreground'
        }`}
      >
        <span className="material-icons-outlined size-3" aria-hidden="true">verified_user</span>
        Admin
      </button>
    </div>
  );
}

function BrandWordmark() {
  const name = COMMON_CONTENT.brand.name;
  const splitIdx = Math.max(0, name.length - 1);
  return (
    <span className="font-serif text-2xl font-semibold tracking-tight">
      <span className="text-[#0f2942] dark:text-[#2F7DB8]">{name.slice(0, splitIdx)}</span>
      <span className="text-[#f59e0b]">{name.slice(splitIdx)}</span>
    </span>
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
  adminSession = null,
  showDevSwitcher = true,
}) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { language, languages, setLanguage } = useLanguage();
  const languageLabel = languages.find((l) => l.code === language)?.label ?? 'English';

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
    scrollMainToTop(true);
  };

  if (isAdminPortal) {
    return (
      <header
        translate="no"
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
            <BrandWordmark />
            <span className="hidden sm:inline-block border-l border-border pl-2.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {adminSession?.role && adminSession.role !== 'SUPER_ADMIN'
                ? 'Staff Verification Desk'
                : COMMON_CONTENT.brand.adminTitle}
            </span>
          </button>

          <div className="hidden sm:flex items-center gap-3 ml-auto text-xs text-muted-foreground">
            <ThemeToggle />
            <HeaderClock />
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex min-w-[4.75rem] items-center justify-between gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-foreground/85 hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span translate="no">{languageLabel}</span>
                  <span className="material-icons-outlined size-3.5 text-muted-foreground" aria-hidden="true">expand_more</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-32">
                {languages.map((lang) => (
                  <DropdownMenuItem key={lang.code} lang={lang.code} translate="no" onClick={() => setLanguage(lang.code)}>
                    {lang.label}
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
      className={`fixed top-0 inset-x-0 z-40 bg-glass-surface backdrop-blur-md backdrop-saturate-150 transition-all ${
        scrolled ? 'border-b border-border/80' : 'border-b border-border/40'
      }`}
    >
      <div className="flex h-12 w-full items-center justify-between gap-4 px-4 sm:px-6">
        {/* Wordmark */}
        <button
          type="button"
          onClick={() => go('home')}
          className="flex items-baseline gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md px-1"
          aria-label="Skandaxis home"
        >
          <BrandWordmark />
        </button>

        {/* Primary Nav */}
        <CustomerPrimaryNav
          items={customerNavItems}
          activePage={activePage}
          viewMode={viewMode}
          onSelect={go}
        />

        {/* Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {showDevSwitcher && (
            <ViewModeSwitcher viewMode={viewMode} onSetViewMode={onSetViewMode} />
          )}

          {/* Account / Auth */}
          {user && user.isLoggedIn ? (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  // The buyer portal sidebar already shows the account and Log out.
                  className={`${activePage === 'dashboard' ? 'hidden' : 'hidden sm:inline-flex'} gap-2 pl-1.5 pr-2.5`}
                >
                  <UserAvatar
                    avatarUrl={user.avatarUrl}
                    initials={user.initials || (user.name || 'US').slice(0, 2).toUpperCase()}
                    sizeClass="size-6"
                  />
                  <span className="max-w-28 truncate">{user.name}</span>
                  <span className="material-icons-outlined size-3.5 text-muted-foreground" aria-hidden="true">expand_more</span>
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
                  <span className="material-icons-outlined size-4 text-muted-foreground" aria-hidden="true">person_outline</span>
                  <span>Profile</span>
                </DropdownMenuItem>
                {onLogout && (
                  <DropdownMenuItem onClick={onLogout} className="gap-2.5 rounded-lg py-2">
                    <span className="material-icons-outlined size-4 text-muted-foreground" aria-hidden="true">logout</span>
                    <span>Log out</span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOpenAuth('login')}
              className="hidden sm:inline-flex text-muted-foreground hover:text-foreground"
            >
              Sign in
            </Button>
          )}

          <ThemeToggle />

          {/* Live Clock & Language */}
          <div className="hidden xl:flex items-center gap-3 border-l border-border/70 pl-3 text-xs text-muted-foreground">
            <HeaderClock />
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex min-w-[4.75rem] items-center justify-between gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-foreground/85 hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span translate="no">{languageLabel}</span>
                  <span className="material-icons-outlined size-3.5 text-muted-foreground" aria-hidden="true">expand_more</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-32">
                {languages.map((lang) => (
                  <DropdownMenuItem key={lang.code} lang={lang.code} translate="no" onClick={() => setLanguage(lang.code)}>
                    {lang.label}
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
                <span className="material-icons-outlined size-4" aria-hidden="true">menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetHeader>
                <SheetTitle className="font-serif text-xl font-semibold text-left">
                  Skandaxis
                </SheetTitle>
              </SheetHeader>
              <div className="mt-6 flex flex-col gap-1">
                {customerNavItems.map((item) => {
                  const isActive =
                    activePage === item.id ||
                    (item.id === 'auctions' && activePage === 'properties');
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => go(item.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`rounded-md px-3 py-2 text-left text-sm font-medium transition-colors ${
                        isActive
                          ? 'text-foreground font-semibold'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <span className="relative inline-block">
                        {item.label}
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[#f0c811]"
                          />
                        )}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => go('dashboard')}
                  className={`rounded-md px-3 py-2 text-left text-sm font-medium ${
                    activePage === 'dashboard'
                      ? 'bg-secondary text-foreground'
                      : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground'
                  }`}
                >
                  Profile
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
                        <span className="material-icons-outlined size-3.5" aria-hidden="true">logout</span>
                        Log out
                      </Button>
                    )}
                  </>
                ) : (
                  <Button variant="outline" onClick={() => { setMobileOpen(false); onOpenAuth('login'); }}>
                    Sign in / Register
                  </Button>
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
                    <span className="material-icons-outlined size-3.5" aria-hidden="true">verified_user</span>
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
