import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, ShieldCheck, Scale, Landmark } from 'lucide-react';
import { Button } from '@/components/ui/button';
import HeroSearchBar from '../components/home/HeroSearchBar';
import ExploreByCity from '../components/home/ExploreByCity';
import PlatformStatsBand from '../components/home/PlatformStatsBand';
import PropertyCard from '../components/PropertyCard';
import PropertyCardSkeleton from '../components/PropertyCardSkeleton';
import { useHorizontalScroll } from '../hooks/useHorizontalScroll';
import { HOME_CONTENT } from '../content/home';
import { ABOUT_CONTENT } from '../content/about';
import { scrollMainToTop } from '../data/propertiesData';

const TRUST_ICON_MAP = {
  shield: ShieldCheck,
  scale: Scale,
  landmark: Landmark,
};

const HERO_BACKGROUNDS = [
  'https://p0.piqsels.com/preview/108/456/1011/white-and-brown-concrete-building.jpg',
  'https://c4.wallpaperflare.com/wallpaper/377/82/449/5bf55b183fa85-wallpaper-preview.jpg',
  'https://c4.wallpaperflare.com/wallpaper/487/98/444/house-road-trees-sky-wallpaper-preview.jpg',
];

const TRUST_POINTS = HOME_CONTENT.trustPoints.map((tp) => ({
  ...tp,
  icon: TRUST_ICON_MAP[tp.iconKey] || ShieldCheck,
}));

function HeroBackdrop() {
  const [bgIndex, setBgIndex] = useState(
    () => Math.floor(Math.random() * HERO_BACKGROUNDS.length)
  );

  useEffect(() => {
    const id = setInterval(() => {
      setBgIndex((prev) => (prev + 1) % HERO_BACKGROUNDS.length);
    }, 6000);
    return () => clearInterval(id);
  }, []);

  return (
    <>
      {HERO_BACKGROUNDS.map((src, idx) => (
        <img
          key={src}
          src={src}
          alt=""
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-1000 ease-in-out ${
            idx === bgIndex ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ))}
    </>
  );
}

export default function HomeView({
  properties = [],
  loading = false,
  apiError = null,
  onRetry,
  onNavigate,
  onViewProperty,
}) {
  const navigate = useNavigate();
  const verifiedListings = (properties || []).filter((p) => p.verified && p.status === 'PUBLISHED');
  const featured = verifiedListings.slice(0, 10);
  const {
    ref: inventoryRef,
    canScrollLeft: canScrollInventoryLeft,
    canScrollRight: canScrollInventoryRight,
    scrollBy: scrollInventoryBy,
  } = useHorizontalScroll(featured.length);

  const handleExplore = (queryString) => {
    navigate(queryString ? `/properties?${queryString}` : '/properties');
    scrollMainToTop();
  };

  const handleSelectCity = (slug, tab) => {
    navigate(`/properties?city=${encodeURIComponent(slug)}&tab=${encodeURIComponent(tab)}`);
    scrollMainToTop();
  };

  const handleViewAllCities = () => {
    navigate('/properties');
    scrollMainToTop();
  };

  return (
    <div className="bg-background">
      {/* Hero + Stats + Trust Points Top Backdrop */}
      <div className="relative overflow-hidden">
        <HeroBackdrop />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-glass-surface-strong via-glass-surface/45 to-transparent"
        />

        {/* 1. Hero Search Bar */}
        <HeroSearchBar properties={properties} onExplore={handleExplore} />

        {/* 2. Platform Stats Band */}
        <PlatformStatsBand />

        {/* 3. Trust Points */}
        <section className="relative z-10 border-b border-border bg-transparent">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 border-t border-border bg-background"
          />
          <div className="relative z-10 mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
            <div className="grid gap-5 md:grid-cols-3">
              {TRUST_POINTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-md border border-glass-border bg-glass-surface-strong p-5 space-y-2.5 backdrop-blur-md backdrop-saturate-150"
                  >
                    <div className="flex items-center gap-3">
                      <div className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-foreground">
                        <Icon className="size-4" />
                      </div>
                      <h2 className="text-sm font-semibold text-foreground">{item.title}</h2>
                    </div>
                    <p className="text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* 4. Explore by City */}
      <ExploreByCity
        properties={properties}
        loading={loading}
        onSelectCity={handleSelectCity}
        onViewAll={handleViewAllCities}
      />

      {/* Featured Verified Listings */}
      {(loading || featured.length > 0 || (apiError && properties.length === 0)) && (
        <section className="mx-auto max-w-[1440px] px-4 pt-6 pb-12 sm:px-6">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-serif text-2xl font-medium text-foreground sm:text-3xl">
                {HOME_CONTENT.featuredInventory.heading}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {HOME_CONTENT.featuredInventory.subtitle}
              </p>
            </div>
            {featured.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => onNavigate('auctions')}>
                {HOME_CONTENT.featuredInventory.viewAllPrefix} {verifiedListings.length} {HOME_CONTENT.featuredInventory.viewAllSuffix}
                <ArrowRight className="size-3.5" />
              </Button>
            )}
          </div>

          {!loading && apiError && properties.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-10 text-center space-y-3">
              <p className="text-sm font-medium text-foreground">Unable to load listings</p>
              <p className="text-xs text-muted-foreground">{apiError}</p>
              {onRetry && (
                <Button variant="outline" size="sm" onClick={onRetry}>
                  Retry
                </Button>
              )}
            </div>
          ) : (
            <div className="relative">
            <div
              ref={inventoryRef}
              className="flex gap-5 overflow-x-auto pb-2 snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {loading && featured.length === 0
                ? Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="shrink-0 w-[320px] sm:w-[400px] snap-start flex [&>*]:w-full">
                      <PropertyCardSkeleton />
                    </div>
                  ))
                : featured.map((property) => (
                    <div key={property.id} className="shrink-0 w-[320px] sm:w-[400px] snap-start flex [&>*]:w-full">
                      <PropertyCard
                        property={property}
                        onView={onViewProperty}
                        variant="home"
                      />
                    </div>
                  ))}
            </div>
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 left-0 z-[5] w-16 sm:w-20 bg-gradient-to-r from-background via-background/45 to-transparent transition-opacity duration-300 ease-out ${
                canScrollInventoryLeft ? 'opacity-100' : 'opacity-0'
              }`}
            />
            <button
              type="button"
              onClick={() => scrollInventoryBy(-420)}
              aria-label="Scroll verified listings left"
              tabIndex={canScrollInventoryLeft ? 0 : -1}
              className={`liquid-glass absolute left-0 -translate-x-1/2 top-1/2 -translate-y-1/2 z-10 flex size-9 items-center justify-center rounded-full text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                canScrollInventoryLeft ? 'opacity-100 scale-100' : 'opacity-0 scale-90 pointer-events-none'
              }`}
            >
              <ChevronLeft className="size-4 -translate-x-px" />
            </button>

            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-y-0 right-0 z-[5] w-16 sm:w-20 bg-gradient-to-l from-background via-background/45 to-transparent transition-opacity duration-300 ease-out ${
                canScrollInventoryRight ? 'opacity-100' : 'opacity-0'
              }`}
            />
            <button
              type="button"
              onClick={() => scrollInventoryBy(420)}
              aria-label="Scroll verified listings right"
              tabIndex={canScrollInventoryRight ? 0 : -1}
              className={`liquid-glass absolute right-0 translate-x-1/2 top-1/2 -translate-y-1/2 z-10 flex size-9 items-center justify-center rounded-full text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                canScrollInventoryRight ? 'opacity-100 scale-100' : 'opacity-0 scale-90 pointer-events-none'
              }`}
            >
              <ChevronRight className="size-4 translate-x-px" />
            </button>
            </div>
          )}
        </section>
      )}

      {/* Minimal About Section */}
      <section className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 border-t border-border">
        <div className="grid gap-8 lg:grid-cols-[1.1fr_1.4fr] lg:items-start">
          <div className="space-y-2.5 max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {ABOUT_CONTENT.eyebrow}
            </p>
            <h2 className="font-serif text-2xl font-medium tracking-tight text-foreground">
              {ABOUT_CONTENT.heading}
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {ABOUT_CONTENT.subtitle}
            </p>
            <div className="pt-1">
              <Button variant="link" size="sm" onClick={() => onNavigate('about')} className="px-0 h-auto text-foreground">
                Read more about SKANDX
                <ArrowRight className="size-3.5" />
              </Button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {ABOUT_CONTENT.principles.map((p) => (
              <div key={p.title} className="rounded-lg border border-border bg-card p-4 space-y-1.5">
                <h3 className="text-sm font-semibold text-foreground">{p.title}</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">{p.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
