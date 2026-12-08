import React, { useState, useMemo } from 'react';
import PropertyCard from '../PropertyCard';
import PropertyCardSkeleton from '../PropertyCardSkeleton';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { getPublishedLocationOptions } from '../../data/propertiesData';
import { HOME_CONTENT } from '../../content/home';

// TODO: Replace fixed fallback list once backend /api/auctions consistently returns granular asset_category values for all 8 sub-types.
const DEFAULT_PROPERTY_TYPES = [
  'Residential Flat',
  'Independent House',
  'Villa',
  'Plot / Land',
  'Commercial Office',
  'Shop / Retail',
  'Industrial',
  'Warehouse',
];

const BUDGET_RANGES = [
  { value: '0-1000000', label: 'Under ₹10 L' },
  { value: '1000000-2500000', label: '₹10 L–₹25 L' },
  { value: '2500000-5000000', label: '₹25 L–₹50 L' },
  { value: '5000000-10000000', label: '₹50 L–₹1 Cr' },
  { value: '10000000-30000000', label: '₹1 Cr–₹3 Cr' },
  { value: '30000000-100000000', label: 'Above ₹3 Cr' },
];

function HeroLocationSpotlight({ properties = [], user = null, loading = false, apiError = null, onViewProperty }) {
  const preferredCity = (user?.city || '').trim();

  const property = useMemo(() => {
    const published = (properties || []).filter(
      (p) => p.verified && p.status === 'PUBLISHED'
    );
    if (published.length === 0) return null;

    if (preferredCity) {
      const needle = preferredCity.toLowerCase();
      const matched = published.filter((p) => {
        const hay = `${p.locality || ''} ${p.district || ''} ${p.state || ''} ${p.city || ''}`.toLowerCase();
        return hay.includes(needle);
      });
      if (matched.length > 0) {
        return matched[Math.floor(Math.random() * matched.length)];
      }
    }

    return published[Math.floor(Math.random() * published.length)];
  }, [properties, preferredCity]);

  if ((loading || apiError) && !property) return <PropertyCardSkeleton variant="home" />;
  if (!property) return null;

  return <PropertyCard property={property} onView={onViewProperty} variant="home" />;
}

export default function HeroSearchBar({ properties = [], user = null, loading = false, apiError = null, onExplore, onViewProperty }) {
  const [locationOpen, setLocationOpen] = useState(false);
  const [selectedStateOrCity, setSelectedStateOrCity] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [budget, setBudget] = useState('');

  const locationOptions = useMemo(() => getPublishedLocationOptions(properties), [properties]);

  const typeOptions = useMemo(() => {
    const fromData = Array.from(
      new Set(
        (properties || [])
          .filter((p) => p.verified && p.assetCategory)
          .map((p) => String(p.assetCategory).replace(/_/g, ' ').trim())
      )
    );
    return fromData.length >= 4 ? fromData : DEFAULT_PROPERTY_TYPES;
  }, [properties]);

  const handleExplore = () => {
    const params = new URLSearchParams();
    params.set('tab', 'property');
    if (selectedStateOrCity) params.set('state', selectedStateOrCity);
    if (propertyType) params.set('type', propertyType);
    if (budget) params.set('budget', budget);
    onExplore?.(params.toString());
  };

  return (
    <section className="relative z-10 bg-transparent text-foreground">
      <div className="mx-auto max-w-[1440px] px-4 pt-24 pb-0 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_440px] xl:grid-cols-[1fr_480px] gap-8 items-center mb-12">
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {HOME_CONTENT.hero.eyebrow}
            </p>
            <h1 className="font-serif text-3xl font-medium tracking-tight text-foreground sm:text-5xl leading-[1.12]">
              {HOME_CONTENT.hero.headline}
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base max-w-2xl">
              {HOME_CONTENT.hero.subtitle}
            </p>
          </div>

          <HeroLocationSpotlight
            properties={properties}
            user={user}
            loading={loading}
            apiError={apiError}
            onViewProperty={onViewProperty}
          />
        </div>

        {/* Search Bar */}
        <div className="mx-auto max-w-5xl">
          <div className="rounded-xl border border-glass-border bg-glass-surface-strong p-1.5 text-foreground backdrop-blur-md backdrop-saturate-150">
                <div className="grid grid-cols-1 divide-y divide-border/70 md:grid-cols-[1fr_1fr_1fr_auto] md:divide-y-0 md:divide-x">
                  {/* Zone 1: Location Combobox */}
                  <div className="flex items-center py-0.5 md:py-0 md:pr-1.5">
                    <Popover open={locationOpen} onOpenChange={setLocationOpen}>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          role="combobox"
                          aria-expanded={locationOpen}
                          className="flex h-10 w-full items-center justify-between gap-2 rounded-lg bg-transparent px-3.5 text-left text-sm transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="inline-flex items-center gap-2.5 min-w-0">
                            <span className="material-icons-outlined size-4 shrink-0 text-muted-foreground" aria-hidden="true">room</span>
                            <span className={selectedStateOrCity ? 'text-foreground font-medium truncate' : 'text-muted-foreground truncate'}>
                              {selectedStateOrCity || HOME_CONTENT.hero.search.locationPlaceholder}
                            </span>
                          </span>
                          <span className="material-icons-outlined size-3.5 shrink-0 text-muted-foreground/70" aria-hidden="true">unfold_more</span>
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-72 p-0" align="start">
                        <Command>
                          <CommandInput placeholder={HOME_CONTENT.hero.search.locationSearchPlaceholder} />
                          {(loading || apiError || locationOptions.length === 0) && (
                            <p role="status" className="px-3 py-2 text-xs text-muted-foreground">
                              {loading ? 'Loading locations…' : apiError
                                ? 'Locations are unavailable. Refresh the page to try again.'
                                : 'No states or districts are available in the current listings.'}
                            </p>
                          )}
                          <CommandList>
                            <CommandEmpty>{HOME_CONTENT.hero.search.locationEmpty}</CommandEmpty>
                            <CommandGroup>
                              <CommandItem
                                value="__all__"
                                onSelect={() => {
                                  setSelectedStateOrCity('');
                                  setLocationOpen(false);
                                }}
                              >
                                <span className={`material-icons-outlined size-4 ${selectedStateOrCity === '' ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true">check</span>
                                {HOME_CONTENT.hero.search.allLocations}
                              </CommandItem>
                              {locationOptions.map((loc) => (
                                <CommandItem
                                  key={loc}
                                  value={loc}
                                  onSelect={() => {
                                    setSelectedStateOrCity(loc);
                                    setLocationOpen(false);
                                  }}
                                >
                                  <span className={`material-icons-outlined size-4 ${selectedStateOrCity === loc ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true">check</span>
                                  {loc}
                                </CommandItem>
                              ))}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>

                  {/* Zone 2: Property Type */}
                  <div className="flex items-center py-0.5 md:py-0 md:px-1.5">
                    <Select value={propertyType} onValueChange={setPropertyType}>
                      <SelectTrigger
                        aria-label="Property Type"
                        className="h-10 data-[size=default]:h-10 w-full rounded-lg border-0 !bg-transparent px-3.5 text-sm transition-colors hover:!bg-secondary/60 focus:ring-2 focus:ring-ring data-[placeholder]:text-muted-foreground"
                      >
                        <span className="inline-flex items-center gap-2.5 truncate">
                          <span className="material-icons-outlined size-4 shrink-0 text-muted-foreground" aria-hidden="true">home</span>
                          <SelectValue placeholder={HOME_CONTENT.hero.search.propertyTypePlaceholder} />
                        </span>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{HOME_CONTENT.hero.search.allPropertyTypes}</SelectItem>
                        {typeOptions.map((t) => (
                          <SelectItem key={t} value={t}>
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Zone 3: Budget */}
                  <div className="flex items-center py-0.5 md:py-0 md:px-1.5">
                    <Select value={budget} onValueChange={setBudget}>
                      <SelectTrigger
                        aria-label="Reserve Budget"
                        className="h-10 data-[size=default]:h-10 w-full rounded-lg border-0 !bg-transparent px-3.5 text-sm transition-colors hover:!bg-secondary/60 focus:ring-2 focus:ring-ring data-[placeholder]:text-muted-foreground"
                      >
                        <span className="inline-flex items-center gap-2.5 truncate">
                          <span className="material-icons-outlined size-4 shrink-0 text-muted-foreground" aria-hidden="true">currency_rupee</span>
                          <SelectValue placeholder={HOME_CONTENT.hero.search.budgetPlaceholder} />
                        </span>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{HOME_CONTENT.hero.search.anyBudget}</SelectItem>
                        {BUDGET_RANGES.map((b) => (
                          <SelectItem key={b.value} value={b.value}>
                            {b.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Zone 4: Explore Button */}
                  <div className="flex items-center pt-1.5 md:pt-0 md:pl-1.5 md:!border-l-0">
                    <Button
                      type="button"
                      onClick={handleExplore}
                      className="h-10 w-full rounded-lg px-6 font-medium transition-all md:w-auto"
                    >
                      <span>{HOME_CONTENT.hero.search.exploreCta}</span>
                      <span className="material-icons-outlined size-4" aria-hidden="true">arrow_forward</span>
                    </Button>
                  </div>
                </div>
              </div>
        </div>
      </div>
    </section>
  );
}
