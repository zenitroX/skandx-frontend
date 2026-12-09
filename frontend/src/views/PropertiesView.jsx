import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import PropertyCard from '../components/PropertyCard';
import PropertyCardSkeleton from '../components/PropertyCardSkeleton';
import { isPlaceholderText, scrollMainToTop } from '../data/propertiesData';
import { useSiteSettings } from '@/hooks/useSiteSettings';

// Internal "no upper limit" value for the budget filter.
const NO_MAX_BUDGET = 100000000;

const ITEMS_PER_PAGE = 10;

export default function PropertiesView({
  properties,
  onViewProperty,
  onContact,
  onOpenShare,
  wishlist = [],
  onToggleWishlist,
  filters,
  setFilters,
  loading = false,
  apiError = null,
  onRetry,
}) {
  const { asset_groups: assetGroups, budget_ranges: budgetRanges } = useSiteSettings();
  const allTypeIds = useMemo(() => assetGroups.map((g) => g.id), [assetGroups]);
  const budgetPresets = useMemo(
    () => [
      { label: 'Any budget', min: 0, max: NO_MAX_BUDGET },
      ...budgetRanges.map((b) => ({ label: b.label, min: b.min ?? 0, max: b.max ?? NO_MAX_BUDGET })),
    ],
    [budgetRanges]
  );
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [showAllCities, setShowAllCities] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchParams, setSearchParams] = useSearchParams();

  const publishedProperties = useMemo(
    () => (properties || []).filter((p) => p.verified && p.status === 'PUBLISHED'),
    [properties]
  );

  const cityOptions = useMemo(() => {
    const seen = new Map();
    for (const p of publishedProperties) {
      const raw = String(p.district || '').trim() || String(p.locality || '').split(',').pop()?.trim() || '';
      if (isPlaceholderText(raw) || raw.toLowerCase() === 'tamil nadu') continue;
      const key = raw.toLowerCase();
      if (!seen.has(key)) seen.set(key, raw);
    }
    return ['All Districts', ...Array.from(seen.values()).sort((a, b) => a.localeCompare(b))];
  }, [publishedProperties]);

  const bankOptions = useMemo(() => {
    const seen = new Map();
    for (const p of publishedProperties) {
      const raw = String(p.bank || '').trim();
      if (isPlaceholderText(raw) || raw.toLowerCase() === 'not available') continue;
      const key = raw.toLowerCase();
      if (!seen.has(key)) seen.set(key, raw);
    }
    return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
  }, [publishedProperties]);

  useEffect(() => {
    scrollMainToTop(true);
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [filters]);

  useEffect(() => {
    const stateParam = searchParams.get('state') || '';
    const cityParam = searchParams.get('city') || '';
    const typeParam = searchParams.get('type') || '';
    const budgetParam = searchParams.get('budget') || '';

    if (!stateParam && !cityParam && !typeParam && !budgetParam) return;

    const locationVal = (cityParam ? cityParam.replace(/-/g, ' ') : stateParam).trim();
    let mappedTypes = allTypeIds;
    if (typeParam && typeParam !== 'all' && allTypeIds.includes(typeParam)) {
      mappedTypes = [typeParam];
    } else if (typeParam && typeParam !== 'all') {
      const low = typeParam.toLowerCase();
      if (low.includes('commercial') || low.includes('office') || low.includes('shop')) mappedTypes = ['commercial'];
      else if (low.includes('plot') || low.includes('land')) mappedTypes = ['land'];
      else if (low.includes('industrial') || low.includes('warehouse')) mappedTypes = ['industrial'];
      else if (low.includes('residential') || low.includes('flat') || low.includes('house') || low.includes('villa')) mappedTypes = ['residential'];
    }

    let minBudget = 0;
    let maxBudget = NO_MAX_BUDGET;
    if (budgetParam && budgetParam !== 'all' && budgetParam.includes('-')) {
      const [minStr, maxStr] = budgetParam.split('-');
      const parsedMin = Number(minStr);
      const parsedMax = Number(maxStr);
      if (!Number.isNaN(parsedMin)) minBudget = parsedMin;
      if (!Number.isNaN(parsedMax) && parsedMax > 0) maxBudget = parsedMax;
    }

    setFilters((prev) => ({
      ...prev,
      location: locationVal || '',
      cities: [],
      banks: [],
      types: mappedTypes,
      minBudget,
      maxBudget,
    }));
  }, [searchParams, setFilters, allTypeIds]);

  const filteredProperties = useMemo(() => {
    let result = [...publishedProperties];

    if (filters.location && filters.location.trim()) {
      const terms = filters.location
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      result = result.filter((p) =>
        terms.some((q) =>
          [p.locality, p.district, p.address, p.title, p.bank].some((field) =>
            (field || '').toLowerCase().includes(q)
          )
        )
      );
    }

    if (filters.cities && filters.cities.length > 0) {
      const selectedCities = filters.cities.map((c) => c.toLowerCase());
      result = result.filter((p) =>
        selectedCities.some(
          (c) =>
            (p.district || '').toLowerCase().includes(c) ||
            (p.locality || '').toLowerCase().includes(c)
        )
      );
    }

    if (filters.types.length > 0) {
      result = result.filter((p) => filters.types.includes(p.type));
    }

    if (filters.minBudget) {
      result = result.filter((p) => (p.reserve || 0) >= filters.minBudget);
    }
    if (filters.maxBudget && filters.maxBudget < NO_MAX_BUDGET) {
      result = result.filter((p) => (p.reserve || 0) <= filters.maxBudget);
    }

    if (filters.banks.length > 0) {
      const selectedBanks = filters.banks.map((b) => b.toLowerCase());
      result = result.filter((p) => selectedBanks.includes(String(p.bank || '').toLowerCase()));
    }

    if (filters.sort === 'ending') {
      const parseEnd = (val) => {
        const ms = typeof val === 'number' && Number.isFinite(val) ? val : val ? Date.parse(val) : NaN;
        return Number.isFinite(ms) ? ms : Infinity;
      };
      result.sort((a, b) => parseEnd(a.auctionEnd) - parseEnd(b.auctionEnd));
    } else if (filters.sort === 'price-asc') {
      result.sort((a, b) => (a.reserve || 0) - (b.reserve || 0));
    } else if (filters.sort === 'price-desc') {
      result.sort((a, b) => (b.reserve || 0) - (a.reserve || 0));
    } else {
      result.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    }

    return result;
  }, [publishedProperties, filters]);

  const handleToggleCity = (city) => {
    if (city === 'All Districts') {
      setFilters((prev) => ({ ...prev, cities: [] }));
      return;
    }
    setFilters((prev) => {
      const current = prev.cities || [];
      const exists = current.some((c) => c.toLowerCase() === city.toLowerCase());
      const next = exists
        ? current.filter((c) => c.toLowerCase() !== city.toLowerCase())
        : [...current, city];
      return { ...prev, cities: next };
    });
  };

  const handleToggleType = (typeId) => {
    setFilters((prev) => {
      const exists = prev.types.includes(typeId);
      return {
        ...prev,
        types: exists ? prev.types.filter((t) => t !== typeId) : [...prev.types, typeId],
      };
    });
  };

  const handleToggleBank = (bank) => {
    setFilters((prev) => {
      const exists = prev.banks.includes(bank);
      return {
        ...prev,
        banks: exists ? prev.banks.filter((b) => b !== bank) : [...prev.banks, bank],
      };
    });
  };

  const handleResetFilters = () => {
    setSearchParams({}, { replace: true });
    setFilters({
      location: '',
      cities: [],
      types: allTypeIds,
      minBudget: 0,
      maxBudget: NO_MAX_BUDGET,
      banks: [],
      sort: 'ending',
    });
  };

  const activeBudgetKey = `${filters.minBudget}-${filters.maxBudget}`;
  const hasExtraCities = cityOptions.length > 4;
  const visibleCities = hasExtraCities && !showAllCities ? cityOptions.slice(0, 3) : cityOptions;
  const selectedCities = (filters.cities || []).map((c) => c.toLowerCase());
  const hasActiveTypesFilter =
    filters.types.length > 0 && filters.types.length < allTypeIds.length;
  const hasActiveBudget =
    (filters.minBudget || 0) > 0 || (filters.maxBudget && filters.maxBudget < NO_MAX_BUDGET);
  const hasAnyActiveFilter =
    Boolean(filters.location?.trim()) ||
    selectedCities.length > 0 ||
    hasActiveTypesFilter ||
    hasActiveBudget ||
    (filters.banks || []).length > 0;

  const renderFiltersContent = () => (
    <div className="space-y-4">
      {/* City / District */}
      <div className="space-y-2">
        <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          City / District
        </Label>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          {visibleCities.map((city) => {
            const isAll = city === 'All Districts';
            const selected = isAll
              ? selectedCities.length === 0
              : selectedCities.includes(city.toLowerCase());
            return (
              <label
                key={city}
                className="flex items-center gap-2 text-xs sm:text-sm text-foreground cursor-pointer truncate"
              >
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => handleToggleCity(city)}
                  className="size-3.5 rounded border-input accent-primary shrink-0 cursor-pointer"
                />
                <span className="truncate" title={city}>{city}</span>
              </label>
            );
          })}
          {hasExtraCities && (
            <button
              type="button"
              onClick={() => setShowAllCities((prev) => !prev)}
              className="flex items-center text-left text-xs font-medium text-primary hover:underline cursor-pointer"
            >
              {showAllCities ? 'Show less' : `Show more (+${cityOptions.length - 3})`}
            </button>
          )}
        </div>
      </div>

      {/* Budget Range */}
      <div className="space-y-2 border-t border-border/70 pt-3.5">
        <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Reserve Budget
        </Label>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Max Budget</span>
            <span className="tabular-nums font-semibold text-foreground">
              {filters.maxBudget >= 50000000
                ? '₹5 Cr+'
                : filters.maxBudget >= 10000000
                  ? `₹${(filters.maxBudget / 10000000).toFixed(2).replace(/\.00$/, '')} Cr`
                  : `₹${Math.round(filters.maxBudget / 100000)} L`}
            </span>
          </div>
          <input
            type="range"
            min={1000000}
            max={50000000}
            step={500000}
            value={Math.min(50000000, Math.max(1000000, Number(filters.maxBudget) || 50000000))}
            aria-label="Adjust maximum reserve budget"
            onChange={(e) => {
              const val = Number(e.target.value);
              setFilters((prev) => ({
                ...prev,
                minBudget: 0,
                maxBudget: val >= 50000000 ? NO_MAX_BUDGET : val,
              }));
            }}
            className="w-full h-1.5 cursor-pointer appearance-none rounded-lg bg-secondary accent-primary"
          />
          <div className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
            <span>₹10 L</span>
            <span>₹2.5 Cr</span>
            <span>₹5 Cr+</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          {budgetPresets.map((b) => {
            const key = `${b.min}-${b.max}`;
            const active = activeBudgetKey === key;
            return (
              <button
                key={b.label}
                type="button"
                onClick={() =>
                  setFilters((prev) => ({ ...prev, minBudget: b.min, maxBudget: b.max }))
                }
                className={`w-full cursor-pointer rounded-md border px-2.5 py-1.5 text-left text-[11px] leading-tight transition-colors truncate ${
                  active
                    ? 'border-brand-navy-border bg-brand-navy-soft text-brand-navy font-semibold'
                    : 'border-border bg-card text-muted-foreground font-medium hover:bg-surface-hover hover:text-foreground'
                }`}
                title={b.label}
              >
                {b.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Property Type */}
      <div className="space-y-2 border-t border-border/70 pt-3.5">
        <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Property Type
        </Label>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
          {assetGroups.map((t) => (
            <label key={t.id} className="flex items-center gap-2 text-xs sm:text-sm text-foreground cursor-pointer truncate">
              <input
                type="checkbox"
                checked={filters.types.includes(t.id)}
                onChange={() => handleToggleType(t.id)}
                className="size-3.5 rounded border-input accent-primary shrink-0 cursor-pointer"
              />
              <span className="truncate">{t.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Empanelled Bank */}
      <div className="space-y-2 border-t border-border/70 pt-3.5">
        <Label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Authorizing Bank
        </Label>
        <div className="space-y-1.5">
          {bankOptions.length === 0 ? (
            <p className="text-xs text-muted-foreground">No banks loaded yet</p>
          ) : (
            bankOptions.map((bank) => (
              <label key={bank} className="flex items-start gap-2 text-xs leading-snug text-foreground cursor-pointer">
                <input
                  type="checkbox"
                  checked={filters.banks.includes(bank)}
                  onChange={() => handleToggleBank(bank)}
                  className="mt-0.5 size-3.5 rounded border-input accent-primary shrink-0 cursor-pointer"
                />
                <span>{bank}</span>
              </label>
            ))
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 pt-6 pb-24 sm:px-6 sm:pt-8 lg:pb-12">
      {/* Page Header + Search & Sort */}
      <div className="mb-6 flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1">
          <h1 className="font-serif text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
            Verified Bank Auction Listings
          </h1>
          <p className="text-sm text-muted-foreground">
            SARFAESI &amp; DRT notices verified by SKANDX. Contact our advisory desk for title
            scrutiny and inspection scheduling.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center lg:w-[540px] lg:shrink-0">
          <div className="relative flex-1">
            <span className="material-icons-outlined pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true">search</span>
            <Input
              value={filters.location}
              onChange={(e) => setFilters({ ...filters, location: e.target.value })}
              placeholder="Search by city, locality, or bank..."
              className="pl-9 pr-8 bg-card"
            />
            {filters.location && (
              <button
                type="button"
                onClick={() => setFilters({ ...filters, location: '' })}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <span className="material-icons-outlined size-4" aria-hidden="true">close</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="default" className="lg:hidden">
                  <span className="material-icons-outlined size-4" aria-hidden="true">tune</span>
                  Filters
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-80 overflow-y-auto">
                <SheetHeader className="flex flex-row items-center justify-between pr-6">
                  <SheetTitle className="font-serif text-lg">Filter Listings</SheetTitle>
                  {hasAnyActiveFilter && (
                    <Button variant="ghost" size="xs" onClick={handleResetFilters}>
                      Reset
                    </Button>
                  )}
                </SheetHeader>
                <div className="mt-5 pb-6">{mobileFiltersOpen && renderFiltersContent()}</div>
              </SheetContent>
            </Sheet>

            <Select
              value={filters.sort}
              onValueChange={(val) => setFilters({ ...filters, sort: val })}
            >
              <SelectTrigger className="w-44 sm:w-48 bg-card" aria-label="Sort listings">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ending">Sort: Ending Soon</SelectItem>
                <SelectItem value="featured">Sort: Featured</SelectItem>
                <SelectItem value="price-asc">Reserve: Low to High</SelectItem>
                <SelectItem value="price-desc">Reserve: High to Low</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:sticky lg:top-16 min-w-0">
          <div className="max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-card)] flex flex-col">
            <div className="mb-3 flex items-center justify-between gap-2 shrink-0">
              <h2 className="text-sm font-semibold text-foreground">Filters</h2>
              <Button variant="outline" size="xs" onClick={handleResetFilters} disabled={!hasAnyActiveFilter}>
                <span className="material-icons-outlined size-3" aria-hidden="true">restart_alt</span>
                Reset
              </Button>
            </div>
            <div>{renderFiltersContent()}</div>
          </div>
        </aside>

        {/* Main Listings Area */}
        <div className="space-y-4 min-w-0">
          {hasAnyActiveFilter && (
            <div className="flex flex-wrap items-center gap-2">
              {filters.location?.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchParams({}, { replace: true });
                    setFilters((prev) => ({ ...prev, location: '' }));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-brand-navy-border bg-brand-navy-soft px-2.5 py-1 text-xs font-medium text-brand-navy hover:bg-brand-navy-soft/80 cursor-pointer"
                >
                  <span>Search: {filters.location}</span>
                  <span className="material-icons-outlined size-3" aria-hidden="true">close</span>
                </button>
              )}
              {(filters.cities || []).map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => handleToggleCity(city)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-brand-navy-border bg-brand-navy-soft px-2.5 py-1 text-xs font-medium text-brand-navy hover:bg-brand-navy-soft/80 cursor-pointer"
                >
                  <span>District: {city}</span>
                  <span className="material-icons-outlined size-3" aria-hidden="true">close</span>
                </button>
              ))}
              {hasActiveTypesFilter &&
                filters.types.map((tId) => {
                  const label = assetGroups.find((t) => t.id === tId)?.label || tId;
                  return (
                    <button
                      key={tId}
                      type="button"
                      onClick={() => handleToggleType(tId)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-surface-hover cursor-pointer"
                    >
                      <span>{label}</span>
                      <span className="material-icons-outlined size-3" aria-hidden="true">close</span>
                    </button>
                  );
                })}
              {hasActiveBudget && (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, minBudget: 0, maxBudget: NO_MAX_BUDGET }))}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-surface-hover cursor-pointer"
                >
                  <span>
                    Budget:{' '}
                    {filters.minBudget > 0
                      ? `₹${Math.round(filters.minBudget / 100000)}L–`
                      : 'Up to '}
                    {filters.maxBudget >= NO_MAX_BUDGET
                      ? 'Any'
                      : filters.maxBudget >= 10000000
                        ? `₹${(filters.maxBudget / 10000000).toFixed(2).replace(/\.00$/, '')} Cr`
                        : `₹${Math.round(filters.maxBudget / 100000)} L`}
                  </span>
                  <span className="material-icons-outlined size-3" aria-hidden="true">close</span>
                </button>
              )}
              {(filters.banks || []).map((bank) => (
                <button
                  key={bank}
                  type="button"
                  onClick={() => handleToggleBank(bank)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-surface-hover cursor-pointer"
                >
                  <span className="max-w-44 truncate">{bank}</span>
                  <span className="material-icons-outlined size-3 shrink-0" aria-hidden="true">close</span>
                </button>
              ))}
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-medium text-muted-foreground hover:text-foreground underline-offset-4 hover:underline px-1 cursor-pointer"
              >
                Clear all
              </button>
            </div>
          )}

          <p className="text-xs text-muted-foreground tabular-nums">
            {filteredProperties.length > ITEMS_PER_PAGE ? (
              <>
                Showing{' '}
                <strong className="text-foreground">
                  {(Math.min(currentPage, Math.max(1, Math.ceil(filteredProperties.length / ITEMS_PER_PAGE))) - 1) * ITEMS_PER_PAGE + 1}
                  –
                  {Math.min(
                    Math.min(currentPage, Math.max(1, Math.ceil(filteredProperties.length / ITEMS_PER_PAGE))) * ITEMS_PER_PAGE,
                    filteredProperties.length
                  )}
                </strong>{' '}
                of <strong className="text-foreground">{filteredProperties.length}</strong> verified
                bank auction properties
              </>
            ) : (
              <>
                Showing <strong className="text-foreground">{filteredProperties.length}</strong> verified
                bank auction properties
              </>
            )}
          </p>

          {loading ? (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <PropertyCardSkeleton key={n} />
              ))}
            </div>
          ) : apiError && properties.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-10 text-center space-y-3">
              <p className="text-sm font-medium text-foreground">Unable to load listings</p>
              <p className="text-xs text-muted-foreground">{apiError}</p>
              {onRetry && (
                <Button variant="outline" size="sm" onClick={onRetry}>
                  <span className="material-icons-outlined size-3.5" aria-hidden="true">restart_alt</span>
                  Retry
                </Button>
              )}
            </div>
          ) : filteredProperties.length > 0 ? (
            (() => {
              const totalPages = Math.max(1, Math.ceil(filteredProperties.length / ITEMS_PER_PAGE));
              const safePage = Math.min(currentPage, totalPages);
              const startIdx = (safePage - 1) * ITEMS_PER_PAGE;
              const pageItems = filteredProperties.slice(startIdx, startIdx + ITEMS_PER_PAGE);

              const goToPage = (p) => {
                const next = Math.max(1, Math.min(totalPages, p));
                setCurrentPage(next);
                document.getElementById('main')?.scrollTo({ top: 0, behavior: 'smooth' });
              };

              const pages = [];
              if (totalPages <= 7) {
                for (let i = 1; i <= totalPages; i += 1) pages.push(i);
              } else {
                pages.push(1);
                if (safePage > 3) pages.push('...');
                for (let i = Math.max(2, safePage - 1); i <= Math.min(totalPages - 1, safePage + 1); i += 1) {
                  pages.push(i);
                }
                if (safePage < totalPages - 2) pages.push('...');
                pages.push(totalPages);
              }

              return (
                <>
                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                    {pageItems.map((property) => (
                      <PropertyCard
                        key={property.id}
                        property={property}
                        onView={onViewProperty}
                        onContact={onContact}
                        onShare={onOpenShare}
                        isWishlisted={wishlist.includes(property.id)}
                        onToggleWishlist={onToggleWishlist}
                      />
                    ))}
                  </div>

                  {totalPages > 1 && (
                    <Pagination className="mt-8">
                      <PaginationContent>
                        <PaginationItem>
                          <PaginationPrevious
                            href={`?page=${Math.max(1, safePage - 1)}`}
                            aria-disabled={safePage <= 1}
                            tabIndex={safePage <= 1 ? -1 : undefined}
                            className={safePage <= 1 ? 'pointer-events-none opacity-50' : ''}
                            onClick={(e) => {
                              e.preventDefault();
                              if (safePage > 1) goToPage(safePage - 1);
                            }}
                          />
                        </PaginationItem>

                        {pages.map((item, idx) =>
                          item === '...' ? (
                            <PaginationItem key={`ellipsis-${idx}`}>
                              <PaginationEllipsis />
                            </PaginationItem>
                          ) : (
                            <PaginationItem key={item}>
                              <PaginationLink
                                href={`?page=${item}`}
                                isActive={item === safePage}
                                onClick={(e) => {
                                  e.preventDefault();
                                  goToPage(item);
                                }}
                                className="tabular-nums"
                              >
                                {item}
                              </PaginationLink>
                            </PaginationItem>
                          )
                        )}

                        <PaginationItem>
                          <PaginationNext
                            href={`?page=${Math.min(totalPages, safePage + 1)}`}
                            aria-disabled={safePage >= totalPages}
                            tabIndex={safePage >= totalPages ? -1 : undefined}
                            className={safePage >= totalPages ? 'pointer-events-none opacity-50' : ''}
                            onClick={(e) => {
                              e.preventDefault();
                              if (safePage < totalPages) goToPage(safePage + 1);
                            }}
                          />
                        </PaginationItem>
                      </PaginationContent>
                    </Pagination>
                  )}
                </>
              );
            })()
          ) : (
            <div className="rounded-lg border border-border bg-card p-10 text-center space-y-3">
              <p className="text-sm font-medium text-foreground">
                No verified listings match your current filters.
              </p>
              <p className="text-xs text-muted-foreground">
                Broaden your city, reserve budget, or authorizing bank selection.
              </p>
              <Button variant="outline" size="sm" onClick={handleResetFilters}>
                <span className="material-icons-outlined size-3.5" aria-hidden="true">restart_alt</span>
                Reset filters
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
