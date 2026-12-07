import React, { useState } from 'react';
import { Check, Heart, MapPin, Building2, Calendar, PhoneCall } from 'lucide-react';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatPriceShort, formatLocation, typeLabel, formatInrExact } from '../data/propertiesData';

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
  const locationText = formatLocation(property.locality) || 'Tamil Nadu';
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
        className="group flex flex-col gap-0 py-0 overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-muted-foreground/50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
            <h3 className="font-serif text-base font-semibold leading-snug text-foreground group-hover:underline underline-offset-4 truncate">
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
    <Card className="group flex flex-col justify-between gap-0 py-0 overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-input">
      <div
        onClick={() => onView?.(property.id)}
        className="relative aspect-[16/10] w-full overflow-hidden bg-secondary flex items-center justify-center cursor-pointer"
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
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
          />
        ) : (
          <Building2 className="size-8 text-muted-foreground/50" />
        )}
      </div>
      <CardHeader className="space-y-2.5 pt-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          {isVerified ? (
            <Badge
              variant="outline"
              className="border-verified-border bg-verified-soft text-verified-foreground font-medium text-[11px] px-2 py-0.5 rounded"
            >
              <Check className="size-3 stroke-[2.5]" />
              Verified
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="border-pending-border bg-pending-soft text-pending-foreground font-medium text-[11px] px-2 py-0.5 rounded"
            >
              Pending Review
            </Badge>
          )}

          <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            {typeLabel(property.type)}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onView?.(property.id)}
          className="text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
        >
          <h3 className="font-serif text-lg font-semibold leading-snug text-foreground group-hover:underline underline-offset-4 line-clamp-2">
            {property.title}
          </h3>
        </button>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 min-w-0">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">{locationText}</span>
          </span>
          <span className="inline-flex items-center gap-1 min-w-0">
            <Building2 className="size-3.5 shrink-0" />
            <span className="truncate">{property.bank}</span>
          </span>
        </div>
      </CardHeader>

      <CardContent className="pt-0 pb-3">
        <div className="grid grid-cols-2 gap-3 rounded-md border border-border bg-secondary/40 px-3 py-2.5">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Reserve Price
            </p>
            <p className="tabular-nums text-base font-semibold text-foreground mt-0.5">
              {formatInrExact(property.reserve)}
            </p>
            {property.reserve != null && (
              <p className="tabular-nums text-[11px] text-muted-foreground">
                {formatPriceShort(property.reserve)}
              </p>
            )}
          </div>
          <div className="border-l border-border pl-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Auction Date
            </p>
            <p className="tabular-nums inline-flex items-center gap-1 text-sm font-medium text-foreground mt-0.5">
              <Calendar className="size-3.5 text-muted-foreground shrink-0" />
              <span>{formatAuctionDate(property.auctionEnd)}</span>
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {property.possessionType || 'Physical'} possession
            </p>
          </div>
        </div>
      </CardContent>

      <CardFooter className="pt-0 pb-4 flex items-center gap-2">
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
