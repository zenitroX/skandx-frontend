import React, { useState, useEffect, useRef } from 'react';
import { API_BASE } from '../../data/api';
import { formatIndianNumber } from '../../utils/formatIndianNumber';

function AnimatedStatValue({ value, currency = false, isVisible }) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    if (value === null || value === undefined) {
      setDisplay(null);
      return;
    }
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!isVisible || reduced) {
      setDisplay(value);
      return;
    }

    const duration = 700;
    const start = performance.now();
    let rafId = 0;

    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(value * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, isVisible]);

  if (value === null || value === undefined) {
    return (
      <span title="Not yet tracked" className="cursor-help">
        —
      </span>
    );
  }

  return <span>{formatIndianNumber(display ?? value, { currency })}</span>;
}

export default function PlatformStatsBand() {
  const [stats, setStats] = useState({
    assets_listed: null,
    auctions_tracked: null,
    auctioned_asset_value: null,
    registered_buyers: null,
  });
  const [isVisible, setIsVisible] = useState(false);
  const bandRef = useRef(null);

  useEffect(() => {
    let active = true;
    const candidates = [
      API_BASE ? `${API_BASE}/api/stats` : null,
      '/api/stats',
      'http://localhost:8000/api/stats',
    ].filter(Boolean);

    (async () => {
      for (const url of candidates) {
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) continue;
          const json = await res.json();
          if (active && json?.data) {
            setStats(json.data);
            return;
          }
        } catch {
          // Try next candidate
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const el = bandRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const items = [
    { label: 'Assets Listed', value: stats.assets_listed, currency: false },
    { label: 'Auctions Tracked', value: stats.auctions_tracked, currency: false },
    { label: 'Auctioned Asset Value', value: stats.auctioned_asset_value, currency: true },
    { label: 'Registered Buyers', value: stats.registered_buyers, currency: false },
  ];

  return (
    <section ref={bandRef} className="relative z-10 -mt-16 w-full border-b border-border bg-transparent text-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 border-t border-border bg-background"
      />
      <div className="relative z-10 mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {items.map((item) => (
            <div
              key={item.label}
              className="rounded-md border border-border bg-card px-4 py-3.5"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {item.label}
              </p>
              <p className="tabular-nums font-serif text-xl font-medium text-foreground mt-1 sm:text-2xl">
                <AnimatedStatValue
                  value={item.value}
                  currency={item.currency}
                  isVisible={isVisible}
                />
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
