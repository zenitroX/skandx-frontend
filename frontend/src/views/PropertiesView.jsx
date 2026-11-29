import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, RotateCcw, Search, X } from 'lucide-react';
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
import PropertyCard from '../components/PropertyCard';

const PROPERTY_TYPES = [
  { id: 'residential', label: 'Residential' },
  { id: 'commercial', label: 'Commercial' },
  { id: 'land', label: 'Land / Plots' },
  { id: 'industrial', label: 'Industrial' },
];

const AVAILABLE_BANKS = ['Canara Bank', 'SBI', 'ICICI Bank', 'Indian Bank', 'Others'];

const CITIES = [
  'All Districts',
  'Chennai',
  'Coimbatore',
  'Madurai',
  'Tiruchirappalli',
  'Salem',
  'Vellore',
];

const BUDGET_PRESETS = [
  { label: 'Any budget', min: 0, max: 100000000 },
  { label: 'Under ₹50 Lakhs', min: 0, max: 5000000 },
  { label: '₹50 Lakhs – ₹1.5 Cr', min: 5000000, max: 15000000 },
  { label: 'Above ₹1.5 Cr', min: 15000000, max: 100000000 },
];

export default function PropertiesView({
  properties,
  onViewProperty,
  onContact,
  wishlist = [],
  onToggleWishlist,
  filters,
  setFilters,
  loading = false,
}) {
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [searchParams] = useSearchParams();
  const activeTabParam = searchParams.get('tab') || 'property';

  useEffect(() => {
    const stateParam = searchParams.get('state') || '';
    const cityParam = searchParams.get('city') || '';
    const typeParam = searchParams.get('type') || '';
    const budgetParam = searchParams.get('budget') || '';

    if (!stateParam && !cityParam && !typeParam && !budgetParam) return;

    const locationVal = (cityParam ? cityParam.replace(/-/g, ' ') : stateParam).trim();
    let mappedTypes = ['residential', 'commercial', 'land', 'industrial'];
    if (typeParam && typeParam !== 'all') {
      const low = typeParam.toLowerCase();
      if (low.includes('commercial') || low.includes('office') || low.includes('shop')) mappedTypes = ['commercial'];
      else if (low.includes('plot') || low.includes('land')) mappedTypes = ['land'];
      else if (low.includes('industrial') || low.includes('warehouse')) mappedTypes = ['industrial'];
      else if (low.includes('residential') || low.includes('flat') || low.includes('house') || low.includes('villa')) mappedTypes = ['residential'];
    }

    let minBudget = 0;
    let maxBudget = 100000000;
    if (budgetParam && budgetParam !== 'all' && budgetParam.includes('-')) {
      const [minStr, maxStr] = budgetParam.split('-');
      const parsedMin = Number(minStr);
      const parsedMax = Number(maxStr);
      if (!Number.isNaN(parsedMin)) minBudget = parsedMin;
      if (!Number.isNaN(parsedMax) && parsedMax > 0) maxBudget = parsedMax;
    }

    setFilters((prev) => ({
      ...prev,
      ...(locationVal ? { location: locationVal } : {}),
      types: mappedTypes,
      minBudget,
      maxBudget,
    }));
  }, [searchParams, setFilters]);

  const filteredProperties = useMemo(() => {
    if (activeTabParam === 'movable') return [];
    let result = (properties || []).filter((p) => p.verified && p.status === 'PUBLISHED');

    if (filters.location && filters.location.trim()) {
      const q = filters.location.toLowerCase().trim();
      result = result.filter(
        (p) =>
          (p.locality || '').toLowerCase().includes(q) ||
          (p.address || '').toLowerCase().includes(q) ||
          (p.title || '').toLowerCase().includes(q) ||
          (p.bank || '').toLowerCase().includes(q)
      );
    }

    if (filters.types.length > 0) {
      result = result.filter((p) => filters.types.includes(p.type));
    }

    if (filters.minBudget) {
      result = result.filter((p) => (p.reserve || 0) >= filters.minBudget);
    }
    if (filters.maxBudget && filters.maxBudget < 100000000) {
      result = result.filter((p) => (p.reserve || 0) <= filters.maxBudget);
    }

    if (filters.banks.length > 0) {
      result = result.filter((p) => {
        if (filters.banks.includes(p.bank)) return true;
        if (filters.banks.includes('Others')) {
          return !['Canara Bank', 'SBI', 'ICICI Bank', 'Indian Bank'].includes(p.bank);
        }
        return false;
      });
    }

    if (filters.sort === 'ending') {
      result.sort((a, b) => (a.auctionEnd || Infinity) - (b.auctionEnd || Infinity));
    } else if (filters.sort === 'price-asc') {
      result.sort((a, b) => (a.reserve || 0) - (b.reserve || 0));
    } else if (filters.sort === 'price-desc') {
      result.sort((a, b) => (b.reserve || 0) - (a.reserve || 0));
    } else {
      result.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    }

    return result;
  }, [properties, filters, activeTabParam]);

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
    setFilters({
      location: '',
      types: ['residential', 'commercial', 'land', 'industrial'],
      minBudget: 0,
      maxBudget: 100000000,
      banks: ['Canara Bank', 'SBI', 'ICICI Bank', 'Indian Bank', 'Others'],
      sort: 'ending',
    });
  };

  const activeBudgetKey = `${filters.minBudget}-${filters.maxBudget}`;

  const renderFiltersContent = () => (
    <div className="space-y-6">
      {/* City / District */}
      <div className="space-y-2">
        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          City / District
        </Label>
        <div className="flex flex-wrap gap-1.5">
          {CITIES.map((city) => {
            const isAll = city === 'All Districts';
            const selected = isAll
              ? !filters.location
              : filters.location.toLowerCase() === city.toLowerCase();
            return (
              <button
                key={city}
                type="button"
                onClick={() =>
                  setFilters((prev) => ({ ...prev, location: isAll ? '' : city }))
                }
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  selected
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground'
                }`}
              >
                {city}
              </button>
            );
          })}
        </div>
      </div>

      {/* Budget Range */}
      <div className="space-y-2">
        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Reserve Budget
        </Label>
        <div className="space-y-1.5">
          {BUDGET_PRESETS.map((b) => {
            const key = `${b.min}-${b.max}`;
            const active = activeBudgetKey === key;
            return (
              <button
                key={b.label}
                type="button"
                onClick={() =>
                  setFilters((prev) => ({ ...prev, minBudget: b.min, maxBudget: b.max }))
                }
                className={`w-full rounded-md border px-3 py-1.5 text-left text-xs font-medium transition-colors ${
                  active
                    ? 'border-foreground bg-secondary text-foreground font-semibold'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground'
                }`}
              >
                {b.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Property Type */}
      <div className="space-y-2">
        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Property Type
        </Label>
        <div className="space-y-1.5">
          {PROPERTY_TYPES.map((t) => (
            <label key={t.id} className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={filters.types.includes(t.id)}
                onChange={() => handleToggleType(t.id)}
                className="rounded border-input"
              />
              <span>{t.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Empanelled Bank */}
      <div className="space-y-2">
        <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Authorizing Bank
        </Label>
        <div className="space-y-1.5">
          {AVAILABLE_BANKS.map((bank) => (
            <label key={bank} className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={filters.banks.includes(bank)}
                onChange={() => handleToggleBank(bank)}
                className="rounded border-input"
              />
              <span>{bank}</span>
            </label>
          ))}
        </div>
      </div>

      <Button variant="outline" size="sm" onClick={handleResetFilters} className="w-full">
        <RotateCcw className="size-3.5" />
        Reset all filters
      </Button>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      {/* Page Header */}
      <div className="mb-6 border-b border-border pb-5">
        <h1 className="font-serif text-3xl font-medium text-foreground">
          Verified Bank Auction Listings
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          SARFAESI &amp; DRT notices verified by SKANDX. Contact our advisory desk for title
          scrutiny and inspection scheduling.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 rounded-lg border border-border bg-card p-5">
            <h2 className="mb-4 text-sm font-semibold text-foreground">Filters</h2>
            {renderFiltersContent()}
          </div>
        </aside>

        {/* Main Listings Area */}
        <div className="space-y-5 min-w-0">
          {/* Search + Sort + Mobile Filter Trigger */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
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
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
                <SheetTrigger asChild>
                  <Button variant="outline" size="default" className="lg:hidden">
                    <SlidersHorizontal className="size-4" />
                    Filters
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="w-80 overflow-y-auto">
                  <SheetHeader>
                    <SheetTitle className="font-serif text-lg">Filter Listings</SheetTitle>
                  </SheetHeader>
                  <div className="mt-5">{renderFiltersContent()}</div>
                </SheetContent>
              </Sheet>

              <Select
                value={filters.sort}
                onValueChange={(val) => setFilters({ ...filters, sort: val })}
              >
                <SelectTrigger className="w-48 bg-card" aria-label="Sort listings">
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

          <p className="text-xs text-muted-foreground tabular-nums">
            Showing <strong className="text-foreground">{filteredProperties.length}</strong> verified
            bank auction properties
          </p>

          {loading ? (
            <div className="grid gap-5 md:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <Skeleton key={n} className="h-64 w-full rounded-lg" />
              ))}
            </div>
          ) : filteredProperties.length > 0 ? (
            <div className="grid gap-5 md:grid-cols-2">
              {filteredProperties.map((property) => (
                <PropertyCard
                  key={property.id}
                  property={property}
                  onView={onViewProperty}
                  onContact={onContact}
                  isWishlisted={wishlist.includes(property.id)}
                  onToggleWishlist={onToggleWishlist}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-card p-10 text-center space-y-3">
              <p className="text-sm font-medium text-foreground">
                No verified listings match your current filters.
              </p>
              <p className="text-xs text-muted-foreground">
                Broaden your city, reserve budget, or authorizing bank selection.
              </p>
              <Button variant="outline" size="sm" onClick={handleResetFilters}>
                <RotateCcw className="size-3.5" />
                Reset filters
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
