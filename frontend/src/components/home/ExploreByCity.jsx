import React, { useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useHorizontalScroll } from '../../hooks/useHorizontalScroll';
import { HOME_CONTENT } from '../../content/home';
import { isPlaceholderText } from '../../data/propertiesData';
import { useSiteSettings } from '@/hooks/useSiteSettings';

// Generic skyline photos, used only for cities without their own photo in
// site_settings.city_images ({ "chennai": "https://..." }).
const CITY_IMAGES = [
  'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?auto=format&fit=crop&w=640&q=75',
  'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?auto=format&fit=crop&w=640&q=75',
  'https://images.unsplash.com/photo-1596176530529-78163a4f7af2?auto=format&fit=crop&w=640&q=75',
  'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?auto=format&fit=crop&w=640&q=75',
  'https://images.unsplash.com/photo-1587474260584-136574528ed5?auto=format&fit=crop&w=640&q=75',
  'https://images.unsplash.com/photo-1524492412937-b28074a5d7da?auto=format&fit=crop&w=640&q=75',
  'https://images.unsplash.com/photo-1595658658481-d53d3f999875?auto=format&fit=crop&w=640&q=75',
  'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=640&q=75',
];

function getCityImage(slug) {
  let hash = 0;
  for (let i = 0; i < slug.length; i += 1) {
    hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  }
  return CITY_IMAGES[hash % CITY_IMAGES.length];
}

function toCitySlug(name) {
  return String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function CityTile({ city, tab, onSelectCity }) {
  const [imgFailed, setImgFailed] = useState(false);
  const { city_images: cityImages } = useSiteSettings();
  const slug = toCitySlug(city.name);
  const imageUrl = cityImages?.[slug] || getCityImage(slug);

  return (
    <button
      type="button"
      onClick={() => onSelectCity?.(slug, tab)}
      className="group relative shrink-0 w-52 sm:w-64 snap-start text-left rounded-md border border-border bg-card overflow-hidden transition-colors hover:border-muted-foreground/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="relative h-44 sm:h-52 w-full overflow-hidden bg-media-surface flex items-center justify-center">
        {!imgFailed ? (
          <img
            src={imageUrl}
            alt={`${city.name} bank auction properties`}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
          />
        ) : (
          <span className="font-serif text-3xl font-medium text-media-text/80 select-none">
            {city.name.charAt(0).toUpperCase()}
          </span>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-media-surface/80 via-media-surface/35 to-transparent"
        />
        <span className="absolute bottom-3 left-3.5 right-3.5 text-sm font-semibold text-media-text truncate">
          {city.name}
        </span>
      </div>
    </button>
  );
}

export default function ExploreByCity({ properties = [], loading = false, onSelectCity, onViewAll }) {
  const topCities = useMemo(() => {
    const counts = new Map();
    (properties || [])
      .filter((p) => p.verified && p.status === 'PUBLISHED')
      .forEach((p) => {
        const rawCity =
          p.district ||
          (p.locality ? String(p.locality).split(',').slice(-2, -1)[0] || String(p.locality).split(',')[0] : '');
        const clean = String(rawCity || '').trim();
        if (isPlaceholderText(clean) || clean.toLowerCase() === 'tamil nadu') return;
        counts.set(clean, (counts.get(clean) || 0) + 1);
      });

    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 8);
  }, [properties]);

  const { ref: scrollRef, canScrollLeft, canScrollRight, scrollBy } = useHorizontalScroll(topCities.length);

  return (
    <section className="mx-auto max-w-[1440px] px-4 pt-10 pb-8 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <h2 className="font-serif text-2xl font-medium text-foreground sm:text-3xl">
          {HOME_CONTENT.exploreByCity.heading}
        </h2>
        <Button variant="outline" size="sm" onClick={() => onViewAll?.()}>
          {HOME_CONTENT.exploreByCity.viewAllCta}
          <span className="material-icons-outlined size-3.5" aria-hidden="true">arrow_forward</span>
        </Button>
      </div>

      {loading ? (
        <div className="flex gap-4 overflow-x-auto pb-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-52 w-52 sm:w-64 shrink-0 rounded-md" />
          ))}
        </div>
      ) : topCities.length > 0 ? (
        <div className="relative">
          <div
            ref={scrollRef}
            className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {topCities.map((city) => (
              <CityTile key={city.name} city={city} tab="property" onSelectCity={onSelectCity} />
            ))}
          </div>
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 z-[5] w-16 sm:w-20 bg-gradient-to-r from-background via-background/45 to-transparent transition-opacity duration-300 ease-out ${
              canScrollLeft ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <button
            type="button"
            onClick={() => scrollBy(-320)}
            aria-label="Scroll cities left"
            tabIndex={canScrollLeft ? 0 : -1}
            className={`liquid-glass absolute left-0 -translate-x-1/2 top-1/2 -translate-y-1/2 z-10 flex size-9 items-center justify-center rounded-full text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              canScrollLeft ? 'opacity-100 scale-100' : 'opacity-0 scale-90 pointer-events-none'
            }`}
          >
            <span className="material-icons-outlined size-4 -translate-x-px" aria-hidden="true">chevron_left</span>
          </button>

          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 right-0 z-[5] w-16 sm:w-20 bg-gradient-to-l from-background via-background/45 to-transparent transition-opacity duration-300 ease-out ${
              canScrollRight ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <button
            type="button"
            onClick={() => scrollBy(320)}
            aria-label="Scroll cities right"
            tabIndex={canScrollRight ? 0 : -1}
            className={`liquid-glass absolute right-0 translate-x-1/2 top-1/2 -translate-y-1/2 z-10 flex size-9 items-center justify-center rounded-full text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              canScrollRight ? 'opacity-100 scale-100' : 'opacity-0 scale-90 pointer-events-none'
            }`}
          >
            <span className="material-icons-outlined size-4 translate-x-px" aria-hidden="true">chevron_right</span>
          </button>
        </div>
      ) : (
        <div className="rounded-md border border-border bg-card px-5 py-8 text-center">
          <p className="text-sm text-muted-foreground">
            {HOME_CONTENT.exploreByCity.emptyMessage}
          </p>
        </div>
      )}
    </section>
  );
}
