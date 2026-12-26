import React, { useState, useEffect } from 'react';
import MoveableThumbnailCarousel from '@/components/MoveableThumbnailCarousel';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from '@/components/ui/table';
import PropertyCard, { WishlistOverlayButton, ShareOverlayButton } from '../components/PropertyCard';
import {
  formatPriceShort,
  formatSqft,
  typeLabel,
  formatCleanLocation,
  formatPossessionLabel,
  formatInrExact,
  getYoutubeEmbedUrl,
  safeHttpUrl,
  scrollMainToTop,
} from '../data/propertiesData';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { portalsLabel, telHref, whatsappHref } from '@/lib/siteSettings';

export default function PropertyDetailsView({
  property,
  allProperties = [],
  onNavigate,
  onViewProperty,
  onContact,
  wishlist = [],
  onToggleWishlist,
  onOpenShare,
  onOpenSiteVisit,
  onDownloadBrochure,
}) {
  const { contact, process_steps: processSteps, bidding_portals: biddingPortals } = useSiteSettings();
  const [activeIndex, setActiveIndex] = useState(0);
  const [galleryPaused, setGalleryPaused] = useState(false);

  useEffect(() => {
    if (!property?.id) return;
    setActiveIndex(0);
    scrollMainToTop(true);

    const cleanLocality = formatCleanLocation(property.locality, property.state || 'Location as per notice');
    document.title = `${property.title} — Bank Auction in ${cleanLocality} | Skandaxis`;
  }, [property]);

  const rawImages = Array.isArray(property?.images) ? property.images : [];
  const safeImages = rawImages.map((u) => safeHttpUrl(u)).filter(Boolean);
  const images = safeImages.length > 0 ? safeImages : ['/placeholder.svg'];
  const safeVideoUrl = safeHttpUrl(property?.videoUrl);
  const slides = [
    ...images.map((src) => ({ type: 'image', src })),
    ...(safeVideoUrl ? [{ type: 'video', src: safeVideoUrl }] : []),
  ];
  const currentSlide = slides[activeIndex] || slides[0];

  useEffect(() => {
    if (slides.length <= 1 || galleryPaused || currentSlide?.type === 'video') return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 3500);
    return () => clearInterval(id);
  }, [slides.length, galleryPaused, currentSlide?.type]);

  if (!property) return null;

  const isWishlisted = wishlist.includes(property.id);
  const fullAddress = formatCleanLocation(property.address || property.locality, property.state || '');
  const shortLocality = formatCleanLocation(property.locality, '');
  const cleanLocation =
    shortLocality && shortLocality.length <= 120
      ? shortLocality
      : formatCleanLocation(
          [property.district, property.taluk, property.state].filter(Boolean).join(', '),
          fullAddress
        );
  const hasExtendedAddress = Boolean(fullAddress && fullAddress !== cleanLocation);
  const mapQuery = [
    cleanLocation,
    property.pincode && !cleanLocation.includes(String(property.pincode)) ? String(property.pincode).trim() : '',
  ]
    .filter(Boolean)
    .join(', ');
  const mapEmbedUrl = mapQuery
    ? `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=13&output=embed`
    : null;
  const possessionLabel = formatPossessionLabel(property.possessionType, 'As per notice');
  const reserveNum = Number(property.reserve);
  const hasValidReserve = property.reserve != null && property.reserve !== '' && Number.isFinite(reserveNum);
  const emdAmount = property.emd || (hasValidReserve ? Math.round(reserveNum * 0.1) : null);
  const auctionEndDate = property.auctionEnd ? new Date(property.auctionEnd) : null;
  const auctionDateStr =
    auctionEndDate && !Number.isNaN(auctionEndDate.getTime())
      ? auctionEndDate.toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : 'To be announced';

  const similarProperties = allProperties
    .filter((p) => p.id !== property.id && p.verified && (p.type === property.type || p.bank === property.bank))
    .slice(0, 3);

  const whatsappLink = whatsappHref(
    contact,
    `Hello Skandaxis Desk, I am inquiring about verified auction listing: ${property.title} in ${cleanLocation} (Reserve: ${
      hasValidReserve ? formatPriceShort(reserveNum) : 'On request'
    }).`
  );
  const hotlineLink = telHref(contact);

  const dims = property.verificationDimensions || {};
  const dimEntries = Object.entries(dims);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 pb-24 sm:px-6 lg:pb-12">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <button type="button" onClick={() => onNavigate('home')} className="hover:text-foreground">
          Home
        </button>
        <span className="material-icons-outlined size-3.5" aria-hidden="true">chevron_right</span>
        <button type="button" onClick={() => onNavigate('auctions')} className="hover:text-foreground">
          Verified Listings
        </button>
        <span className="material-icons-outlined size-3.5" aria-hidden="true">chevron_right</span>
        <span className="text-foreground font-medium truncate max-w-xs sm:max-w-md">
          {property.title}
        </span>
      </nav>

      {/* Two-Column Detail Layout */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        {/* LEFT COLUMN */}
        <div className="space-y-6 min-w-0">
          {/* Title & Status */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {property.verified ? (
                <Badge variant="outline" className="border-verified-border bg-verified-soft text-verified-foreground rounded">
                  <span className="material-icons-outlined size-3" aria-hidden="true">check</span>
                  Back-Office Verified
                </Badge>
              ) : (
                <Badge variant="outline" className="border-pending-border bg-pending-soft text-pending-foreground rounded">
                  Pending Verification
                </Badge>
              )}
              <Badge variant="secondary" className="rounded font-normal">
                {typeLabel(property.type)}
              </Badge>
              {property.sourcePortal && (
                <Badge variant="outline" className="rounded font-normal text-muted-foreground">
                  Source: {property.sourcePortal}
                </Badge>
              )}
            </div>

            <div className="flex items-start justify-between gap-4">
              <div className="space-y-2 min-w-0">
                <h1 className="font-serif text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
                  {property.title}
                </h1>
              </div>

              <div className="flex items-center gap-2 shrink-0 pt-1">
                <WishlistOverlayButton
                  isWishlisted={isWishlisted}
                  onToggle={(id) => onToggleWishlist?.(id)}
                  propertyId={property.id}
                  hasImage={false}
                />
                <ShareOverlayButton
                  property={property}
                  onShare={(p) => onOpenShare?.(p)}
                  hasImage={false}
                  label="Share listing"
                />
              </div>
            </div>
          </div>

          {/* Media Gallery */}
          <div
            className="space-y-2.5"
            onMouseEnter={() => setGalleryPaused(true)}
            onMouseLeave={() => setGalleryPaused(false)}
          >
            <MoveableThumbnailCarousel
              slides={slides}
              activeIndex={activeIndex}
              onChange={setActiveIndex}
              thumbLabel={(slide, idx) => (slide.type === 'video' ? 'Play video' : `Photo ${idx + 1}`)}
              renderSlide={(slide, idx) =>
                slide.type === 'video' ? (
                  getYoutubeEmbedUrl(slide.src) ? (
                    <iframe
                      src={getYoutubeEmbedUrl(slide.src)}
                      title={`${property.title} video`}
                      className="aspect-video w-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <video
                      src={slide.src}
                      controls
                      autoPlay={idx === activeIndex}
                      muted
                      playsInline
                      className="aspect-video w-full object-cover"
                    />
                  )
                ) : (
                  <img
                    src={slide.src}
                    alt={`${property.title} view ${idx + 1}`}
                    draggable={false}
                    className="aspect-video w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = '/placeholder.svg';
                    }}
                  />
                )
              }
              renderThumb={(slide) =>
                slide.type === 'video' ? (
                  <span className="flex h-full w-full items-center justify-center text-media-text">
                    <span className="material-icons-outlined size-4" aria-hidden="true">videocam</span>
                  </span>
                ) : (
                  <img src={slide.src} alt="" draggable={false} className="pointer-events-none h-full w-full object-cover" />
                )
              }
              overlay={
                <>
                  {slides.length > 1 && activeIndex > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveIndex((prev) => Math.max(0, prev - 1))}
                      aria-label="Previous photo"
                      className="liquid-glass absolute left-3 top-1/2 -translate-y-1/2 flex size-9 items-center justify-center rounded-full text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="material-icons-outlined size-4 -translate-x-px" aria-hidden="true">chevron_left</span>
                    </button>
                  )}
                  {slides.length > 1 && activeIndex < slides.length - 1 && (
                    <button
                      type="button"
                      onClick={() => setActiveIndex((prev) => Math.min(slides.length - 1, prev + 1))}
                      aria-label="Next photo"
                      className="liquid-glass absolute right-3 top-1/2 -translate-y-1/2 flex size-9 items-center justify-center rounded-full text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="material-icons-outlined size-4 translate-x-px" aria-hidden="true">chevron_right</span>
                    </button>
                  )}
                  <div className="tabular-nums pointer-events-none absolute bottom-3 right-3 rounded bg-media-surface/75 px-2 py-0.5 text-xs font-medium text-media-text">
                    {activeIndex + 1} / {slides.length}
                  </div>
                </>
              }
            />
          </div>

          {/* Key Facts Table */}
          <Card className="rounded-lg gap-3 py-5">
            <CardHeader className="pb-0">
              <CardTitle className="font-serif text-lg font-medium">Key Auction Facts</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <Table>
                <TableBody>
                  <TableRow>
                    <TableCell className="text-muted-foreground font-medium w-44">Reserve Price</TableCell>
                    <TableCell className="tabular-nums font-semibold text-foreground">
                      {formatInrExact(property.reserve, 'Not available')}
                      {hasValidReserve && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          ({formatPriceShort(reserveNum)})
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-muted-foreground font-medium">EMD Amount (10%)</TableCell>
                    <TableCell className="tabular-nums font-medium">{formatInrExact(emdAmount, 'Not available')}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-muted-foreground font-medium">Bid Increment</TableCell>
                    <TableCell className="tabular-nums font-medium">
                      {property.increment ? formatInrExact(property.increment, 'Not available') : 'As per bank notice'}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-muted-foreground font-medium">Auction Date &amp; Time</TableCell>
                    <TableCell className="tabular-nums font-medium">{auctionDateStr}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-muted-foreground font-medium">Authorizing Bank</TableCell>
                    <TableCell className="font-medium">
                      {property.bank}
                      {property.branch && property.branch !== 'Not available' ? ` · ${property.branch}` : ''}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-muted-foreground font-medium">Possession Type</TableCell>
                    <TableCell className="font-medium">{possessionLabel}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="text-muted-foreground font-medium">Built-up / Plot Area</TableCell>
                    <TableCell className="tabular-nums font-medium">
                      {property.area ? formatSqft(property.area) : property.areaDescription || 'See notice'}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* What Happens Next Process Strip */}
          <Card className="rounded-lg gap-3 py-5">
            <CardHeader className="pb-0">
              <CardTitle className="font-serif text-lg font-medium">What Happens Next</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
                {processSteps.map((s, i) => (
                  <div key={s.title} className="rounded-md border border-border bg-secondary/30 p-3 space-y-1">
                    <span className="tabular-nums text-xs font-semibold text-muted-foreground">
                      Step {String(i + 1).padStart(2, '0')}
                    </span>
                    <p className="text-sm font-semibold text-foreground">{s.title}</p>
                    <p className="text-xs leading-relaxed text-muted-foreground">{s.desc}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Statutory bidding and EMD deposits occur exclusively on official bank-empanelled
                portals ({portalsLabel(biddingPortals, ', ')}), never directly on Skandaxis.
              </p>
            </CardContent>
          </Card>

          {/* Property Description & Verification */}
          <Card className="rounded-lg gap-3 py-5">
            <CardHeader className="pb-0">
              <CardTitle className="font-serif text-lg font-medium flex items-center gap-2">
                <span className="material-icons-outlined size-4 text-verified" aria-hidden="true">verified_user</span>
                Notice Summary &amp; Risk Disclosures
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
              <p className="text-foreground">{property.desc}</p>

              {hasExtendedAddress && (
                <div className="rounded-md bg-card-subtle p-3 text-xs space-y-1">
                  <p className="font-semibold uppercase tracking-wider text-[10px] text-muted-foreground">
                    Schedule &amp; Address Details
                  </p>
                  <p className="text-foreground leading-relaxed break-words">{fullAddress}</p>
                </div>
              )}

              {dimEntries.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {dimEntries.map(([key, val]) => {
                    const done = val?.status === 'COMPLETED';
                    return (
                      <div key={key} className="flex items-center justify-between rounded-md bg-secondary/50 px-3 py-2 text-xs dark:bg-secondary/60">
                        <span className="capitalize text-foreground">{key.replace(/_/g, ' ')}</span>
                        <span className={done ? 'font-medium text-verified' : 'font-medium text-pending'}>
                          {done ? 'Verified' : 'Pending'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {Array.isArray(property.riskDisclosures) && property.riskDisclosures.length > 0 && (
                <div className="rounded-md border border-pending-border bg-pending-soft/70 p-3 text-xs text-pending-foreground space-y-1">
                  <p className="font-semibold inline-flex items-center gap-1.5">
                    <span className="material-icons-outlined size-3.5 text-pending" aria-hidden="true">warning_amber</span>
                    Disclosed Conditions
                  </p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {property.riskDisclosures.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT STICKY SIDEBAR */}
        <aside className="lg:sticky lg:top-20 space-y-4">
          <Card className="rounded-lg gap-3.5 py-4">
            <CardHeader className="gap-1 px-4 pb-0">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Bank Reserve Price
              </p>
              <p className="tabular-nums font-serif text-3xl font-semibold leading-tight text-foreground">
                {formatInrExact(property.reserve, 'Not available')}
              </p>
            </CardHeader>

            <CardContent className="px-4 pt-0 space-y-2.5">
              <div className="space-y-2">
                <Button size="lg" className="w-full" onClick={() => onContact?.(property)}>
                  <span className="material-icons-outlined size-4" aria-hidden="true">call</span>
                  Contact
                </Button>
                {hotlineLink && (
                  <Button asChild variant="outline" size="sm" className="w-full tabular-nums">
                    <a href={hotlineLink}>
                      <span className="material-icons-outlined size-3.5" aria-hidden="true">call</span>
                      Hotline: {contact.hotline_display}
                    </a>
                  </Button>
                )}
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="w-full bg-verified-soft/60 text-verified-foreground hover:bg-verified-soft-hover/70"
                >
                  <a
                    href={whatsappLink || undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span className="material-icons-outlined size-3.5" aria-hidden="true">chat_bubble_outline</span>
                    WhatsApp Advisory Desk
                  </a>
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button variant="ghost" size="sm" onClick={() => onDownloadBrochure?.(property)} className="text-xs">
                  <span className="material-icons-outlined size-3.5" aria-hidden="true">description</span>
                  Sale Notice
                </Button>
                <Button variant="ghost" size="sm" onClick={() => onOpenSiteVisit?.(property)} className="text-xs">
                  <span className="material-icons-outlined size-3.5" aria-hidden="true">calendar_today</span>
                  Site Visit
                </Button>
              </div>

              <div className="flex items-start gap-1 rounded-md bg-brand-amber/15 p-2.5 text-foreground">
                <span className="material-icons-outlined size-2.5 !h-[1.125rem] !w-3 shrink-0 translate-y-[1.5px] text-brand-amber-foreground" aria-hidden="true">info</span>
                <p className="text-[11px] leading-[1.125rem]">
                  Free to inquire. Substantive legal/bidding mandates carry a proposed 5% success fee
                  only upon winning the auction.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-lg overflow-hidden py-0 gap-0">
            {mapEmbedUrl ? (
              <div className="relative h-52 w-full bg-secondary/40 overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-45 [background-image:linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [background-size:24px_24px]"
                />
                <iframe
                  title={`Map of ${cleanLocation}`}
                  src={mapEmbedUrl}
                  className="relative z-10 h-full w-full border-0 dark:brightness-95"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />
              </div>
            ) : (
              <div className="relative flex flex-col items-center justify-center gap-2.5 bg-secondary/50 px-5 py-7 text-center">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-45 [background-image:linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [background-size:24px_24px]"
                />
                <div className="relative flex size-10 items-center justify-center rounded-full border border-border bg-card shadow-xs text-primary">
                  <span className="material-icons-outlined size-5" aria-hidden="true">room</span>
                </div>
                <p className="relative text-xs font-medium text-muted-foreground">Location preview unavailable</p>
              </div>
            )}
            <div className="px-4 py-3 border-t border-border bg-card space-y-2.5">
              <div className="flex items-start gap-2.5">
                <img src="/icons/map-location.png" alt="" aria-hidden="true" className="mt-0.5 size-6 shrink-0 object-contain" />
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Asset Location
                  </p>
                  <p className="text-xs font-medium text-foreground line-clamp-2" title={mapQuery || cleanLocation}>
                    {mapQuery || cleanLocation}
                  </p>
                </div>
              </div>
            </div>
          </Card>
        </aside>
      </div>

      {/* Mobile Sticky Bottom Action Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-border bg-background/95 px-4 py-3 backdrop-blur-sm lg:hidden">
        <div>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Reserve Price</p>
          <p className="tabular-nums text-base font-semibold text-foreground">
            {formatInrExact(property.reserve, 'Not available')}
          </p>
        </div>
        <Button onClick={() => onContact?.(property)} size="sm">
          <span className="material-icons-outlined size-3.5" aria-hidden="true">call</span>
          Contact Desk
        </Button>
      </div>

      {/* Similar Listings */}
      {similarProperties.length > 0 && (
        <section className="mt-14 border-t border-border pt-10">
          <h2 className="font-serif text-2xl font-medium text-foreground mb-5">
            Similar Verified Auctions
          </h2>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {similarProperties.map((p) => (
              <PropertyCard
                key={p.id}
                property={p}
                onView={onViewProperty}
                onContact={onContact}
                onShare={onOpenShare}
                isWishlisted={wishlist.includes(p.id)}
                onToggleWishlist={onToggleWishlist}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
