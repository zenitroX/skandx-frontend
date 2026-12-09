import React, { useEffect, useRef, useState } from 'react';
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

let preloadPromise = null;
function preloadHeartLottie() {
  if (!preloadPromise) {
    preloadPromise = Promise.all([
      import('lottie-web/build/player/lottie_light'),
      import('../assets/heart-fav.json'),
    ]).catch(() => {
      preloadPromise = null;
      return null;
    });
  }
  return preloadPromise;
}

function formatAuctionDate(ts) {
  if (!ts) return 'To be announced';
  return new Date(ts).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getOverlayIconButtonClass(hasImage) {
  return `relative inline-flex size-8 cursor-pointer items-center justify-center rounded-full bg-transparent transition-transform duration-150 hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
    hasImage
      ? 'text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]'
      : 'text-muted-foreground hover:text-foreground'
  }`;
}

export function WishlistOverlayButton({ isWishlisted, onToggle, propertyId, hasImage = true }) {
  const lottieContainerRef = useRef(null);
  const wasWishlistedRef = useRef(isWishlisted);
  const [lottieReady, setLottieReady] = useState(false);

  useEffect(() => {
    const shouldPlay = isWishlisted && !wasWishlistedRef.current;
    wasWishlistedRef.current = isWishlisted;

    if (!isWishlisted) {
      setLottieReady(false);
      return undefined;
    }

    const container = lottieContainerRef.current;
    if (!container) return undefined;

    let cancelled = false;
    let anim = null;
    let handleComplete = null;

    preloadHeartLottie().then((mods) => {
      if (cancelled || !mods || !lottieContainerRef.current) return;
      const [lottieMod, dataMod] = mods;
      const lottie = lottieMod.default || lottieMod;
      const animationData = dataMod.default || dataMod;
      if (!lottie || !animationData) return;

      container.innerHTML = '';
      anim = lottie.loadAnimation({
        container,
        renderer: 'svg',
        loop: false,
        autoplay: false,
        animationData,
        rendererSettings: {
          preserveAspectRatio: 'xMidYMid meet',
        },
      });

      const endFrame = Math.max(0, (anim.totalFrames || 30) - 1);
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      handleComplete = () => {
        anim?.goToAndStop(endFrame, true);
      };
      anim.addEventListener('complete', handleComplete);
      setLottieReady(true);

      if (shouldPlay && !prefersReducedMotion) {
        anim.goToAndPlay(0, true);
      } else {
        anim.goToAndStop(endFrame, true);
      }
    });

    return () => {
      cancelled = true;
      if (anim) {
        if (handleComplete) anim.removeEventListener('complete', handleComplete);
        anim.destroy();
        anim = null;
      }
    };
  }, [isWishlisted]);

  if (!onToggle) return null;
  return (
    <button
      type="button"
      onPointerEnter={preloadHeartLottie}
      onFocus={preloadHeartLottie}
      onClick={(e) => {
        e.stopPropagation();
        onToggle(propertyId);
      }}
      aria-label={isWishlisted ? 'Remove from saved' : 'Save property'}
      aria-pressed={isWishlisted}
      className={getOverlayIconButtonClass(hasImage)}
    >
      {isWishlisted ? (
        <span key="wishlisted" className="relative inline-flex size-8 items-center justify-center">
          <span
            ref={lottieContainerRef}
            className={`pointer-events-none absolute left-1/2 top-1/2 size-20 -translate-x-1/2 -translate-y-1/2 mt-px [&>svg]:block [&>svg]:h-full [&>svg]:w-full ${
              lottieReady ? 'opacity-100' : 'opacity-0'
            }`}
            aria-hidden="true"
          />
          {!lottieReady && (
            <span className="material-icons-outlined size-5 text-destructive" aria-hidden="true">
              favorite
            </span>
          )}
        </span>
      ) : (
        <span key="unwishlisted" className="material-icons-outlined size-5" aria-hidden="true">
          favorite_border
        </span>
      )}
    </button>
  );
}

export function ShareOverlayButton({ property, onShare, hasImage = true, label = 'Share property' }) {
  if (!onShare) return null;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onShare(property);
      }}
      aria-label={label}
      className={getOverlayIconButtonClass(hasImage)}
    >
      <span className="material-icons-outlined size-5" aria-hidden="true">
        share
      </span>
    </button>
  );
}

function CardOverlayActions({ property, isWishlisted, onToggleWishlist, onShare, hasImage }) {
  if (!onToggleWishlist && !onShare) return null;
  return (
    <div className="absolute top-2.5 right-2.5 z-10 flex flex-col items-center gap-1.5">
      <WishlistOverlayButton
        isWishlisted={isWishlisted}
        onToggle={onToggleWishlist}
        propertyId={property.id}
        hasImage={hasImage}
      />
      <ShareOverlayButton property={property} onShare={onShare} hasImage={hasImage} />
    </div>
  );
}

export default function PropertyCard({
  property,
  onView,
  onContact,
  onShare,
  isWishlisted = false,
  onToggleWishlist,
  variant = 'default',
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const locationText = formatCleanLocation(property.locality, property.state || 'Location as per notice');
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
          <CardOverlayActions
            property={property}
            isWishlisted={isWishlisted}
            onToggleWishlist={onToggleWishlist}
            onShare={onShare}
            hasImage={Boolean(imgSrc && !imgFailed)}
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
            <span className="material-icons-outlined size-8 text-muted-foreground/50" aria-hidden="true">apartment</span>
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
            <span className="material-icons-outlined size-3.5 shrink-0" aria-hidden="true">room</span>
            <span className="truncate">{locationText}</span>
          </p>

          <p className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
            <span className="material-icons-outlined size-3.5 shrink-0" aria-hidden="true">apartment</span>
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
        {imgSrc && !imgFailed ? (
          <img
            src={imgSrc}
            alt={property.title}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <span className="material-icons-outlined size-8 text-muted-foreground/50" aria-hidden="true">apartment</span>
        )}
      </div>
      <CardHeader className="grid-cols-1 min-w-0 space-y-2 pt-3.5 pb-3 px-4 sm:px-5">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {isVerified ? (
              <Badge variant="verified" className="font-medium text-[11px] px-2 py-0.5 rounded-md">
                <span className="material-icons-outlined size-3" aria-hidden="true">check</span>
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

          {(onToggleWishlist || onShare) && (
            <div className="flex shrink-0 items-center gap-0.5 -mr-1.5">
              <WishlistOverlayButton
                isWishlisted={isWishlisted}
                onToggle={onToggleWishlist}
                propertyId={property.id}
                hasImage={false}
              />
              <ShareOverlayButton property={property} onShare={onShare} hasImage={false} />
            </div>
          )}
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
            <span className="material-icons-outlined size-3.5 shrink-0 text-brand-dusty" aria-hidden="true">room</span>
            <span className="truncate">{locationText}</span>
          </p>
          <p className="flex min-w-0 items-center gap-1.5">
            <span className="material-icons-outlined size-3.5 shrink-0 text-brand-dusty" aria-hidden="true">apartment</span>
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
              <span className="material-icons-outlined size-3.5 text-brand-dusty shrink-0" aria-hidden="true">calendar_today</span>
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
          <span className="material-icons-outlined size-3.5" aria-hidden="true">call</span>
          Contact
        </Button>
        <Button
          type="button"
          variant="gold"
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
