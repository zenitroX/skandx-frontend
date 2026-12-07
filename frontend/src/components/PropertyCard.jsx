import React, { useState } from 'react';
import { Check, Heart, MapPin, Building2, Calendar, PhoneCall } from 'lucide-react';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  formatPriceShort,
  formatCleanLocation,
  formatPossessionLabel,
  typeLabel,
  formatInrExact,
} from '../data/propertiesData';

function formatAuctionDate(ts) {
  if (!ts) return 'To be announced';
  return new Date(ts).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function WishlistOverlayButton({ isWishlisted, onToggle, propertyId }) {
  if (!onToggle) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggle(propertyId);
      }}
      aria-label={isWishlisted ? 'Remove from saved' : 'Save property'}
      className="absolute top-2.5 right-2.5 z-10 inline-flex size-8 items-center justify-center rounded-full bg-background/85 text-foreground backdrop-blur-sm border border-border/60 shadow-sm transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Heart
        className={`size-4 ${isWishlisted ? 'fill-destructive text-destructive' : ''}`}
      />
    </button>
  );
}

export default function PropertyCard({
  property,
  onView,
  onContact,
  isWishlisted = false,
  onToggleWishlist,
  variant = 'default',
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const locationText = formatCleanLocation(property.locality, 'Tamil Nadu');
  const possessionLabel = formatPossessionLabel(property.possessionType, 'As per notice');
  const isVerified = Boolean(property.verified);
  const imgSrc = property.images?.[0] || property.image || '';

  if (variant === 'home') {
    return (
      <Card
        role="button"
        tabIndex={0}
        onClick={() => onView?.(property.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onView?.(property.id);
          }
        }}
        className="group flex flex-col gap-0 py-0 overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-card)] transition-all duration-150 hover:border-border-strong hover:shadow-[var(--shadow-card-hover)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-secondary flex items-center justify-center">
          <WishlistOverlayButton
            isWishlisted={isWishlisted}
            onToggle={onToggleWishlist}
            propertyId={property.id}
          />
          {imgSrc && !imgFailed ? (
            <img
              src={imgSrc}
              alt={property.title}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
            />
          ) : (
            <Building2 className="size-8 text-muted-foreground/50" />
          )}
        </div>

        <div className="px-4 py-3.5 space-y-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-serif text-base font-semibold leading-snug text-foreground group-hover:text-primary transition-colors truncate">
              {property.title}
            </h3>
            <span className="shrink-0 tabular-nums text-sm font-semibold text-foreground">
              {property.reserve != null ? formatPriceShort(property.reserve) : 'On request'}
            </span>
          </div>

          <p className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">{locationText}</span>
          </p>

          <p className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
            <Building2 className="size-3.5 shrink-0" />
            <span className="truncate">{property.bank}</span>
          </p>
        </div>
      </Card>
    );
  }

  return (
    <Card className="group flex min-w-0 w-full flex-col justify-between gap-0 py-0 overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-card)] transition-all duration-150 hover:border-border-strong hover:shadow-[var(--shadow-card-hover)]">
      <div
        onClick={() => onView?.(property.id)}
        className="relative aspect-[16/9] w-full overflow-hidden bg-secondary flex items-center justify-center cursor-pointer"
      >
        <WishlistOverlayButton
          isWishlisted={isWishlisted}
          onToggle={onToggleWishlist}
          propertyId={property.id}
        />
        {imgSrc && !imgFailed ? (
          <img
            src={imgSrc}
            alt={property.title}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <Building2 className="size-8 text-muted-foreground/50" />
        )}
      </div>
      <CardHeader className="grid-cols-1 min-w-0 space-y-2 pt-4 pb-3 px-4 sm:px-5">
        <div className="flex min-w-0 items-center justify-between gap-2">
          {isVerified ? (
            <Badge variant="verified" className="font-medium text-[11px] px-2 py-0.5 rounded-md">
              <Check className="size-3 stroke-[2.5]" />
              Verified
            </Badge>
          ) : (
            <Badge variant="pending" className="font-medium text-[11px] px-2 py-0.5 rounded-md">
              Pending Review
            </Badge>
          )}

          <Badge variant="neutral" className="text-[10px] font-semibold uppercase tracking-wider rounded-md">
            {typeLabel(property.type)}
          </Badge>
        </div>

        <button
          type="button"
          onClick={() => onView?.(property.id)}
          className="min-w-0 w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
        >
          <h3 className="font-serif text-lg font-semibold leading-snug text-foreground hover:text-primary transition-colors line-clamp-2 break-words">
            {property.title}
          </h3>
        </button>

        <div className="min-w-0 space-y-1 text-xs text-muted-foreground">
          <p className="flex min-w-0 items-center gap-1.5">
            <MapPin className="size-3.5 shrink-0 text-brand-dusty" />
            <span className="truncate">{locationText}</span>
          </p>
          <p className="flex min-w-0 items-center gap-1.5">
            <Building2 className="size-3.5 shrink-0 text-brand-dusty" />
            <span className="truncate">{property.bank}</span>
          </p>
        </div>
      </CardHeader>

      <CardContent className="min-w-0 pt-0 pb-3.5 px-4 sm:px-5">
        <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-card-subtle px-3 py-2.5 sm:px-3.5">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Reserve Price
            </p>
            <p className="tabular-nums text-sm sm:text-base font-semibold text-foreground mt-0.5 truncate">
              {formatInrExact(property.reserve)}
            </p>
            {property.reserve != null && (
              <p className="tabular-nums text-[11px] text-muted-foreground truncate">
                {formatPriceShort(property.reserve)}
              </p>
            )}
          </div>
          <div className="min-w-0 border-l border-border pl-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Auction Date
            </p>
            <p className="tabular-nums inline-flex max-w-full items-center gap-1 text-xs sm:text-sm font-medium text-foreground mt-0.5 whitespace-nowrap">
              <Calendar className="size-3.5 text-brand-dusty shrink-0" />
              <span className="truncate">{formatAuctionDate(property.auctionEnd)}</span>
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
              {possessionLabel === 'As per notice'
                ? 'Possession as per notice'
                : `${possessionLabel} possession`}
            </p>
          </div>
        </div>
      </CardContent>

      <CardFooter className="pt-0 pb-4 px-4 sm:px-5 flex items-center gap-2.5">
        <Button
          type="button"
          size="sm"
          className="flex-1"
          onClick={(e) => {
            e.stopPropagation();
            onContact?.(property);
          }}
        >
          <PhoneCall className="size-3.5" />
          Contact
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="px-4"
          onClick={(e) => {
            e.stopPropagation();
            onView?.(property.id);
          }}
        >
          View Details
        </Button>
      </CardFooter>
    </Card>
  );
}
