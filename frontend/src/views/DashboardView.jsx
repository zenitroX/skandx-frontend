import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PhoneInput } from '@/components/ui/phone-input';
import { CityMultiInput } from '@/components/ui/city-multi-input';
import { MAX_PREFERRED_CITIES, joinCities, parseCities } from '@/lib/cities';
import PropertyCard from '../components/PropertyCard';
import { formatIndianNumber } from '../utils/formatIndianNumber';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { portalsLabel, telHref, whatsappHref } from '@/lib/siteSettings';

function formatAuctionDate(iso) {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function auctionCountdown(daysAhead) {
  if (daysAhead == null) return null;
  const days = Math.ceil(daysAhead);
  if (days < 0) return { text: 'Auction closed', tone: 'bg-neutral-soft text-neutral-foreground' };
  if (days === 0) return { text: 'Today', tone: 'bg-destructive-soft text-destructive-soft-foreground' };
  if (days <= 7) return { text: `In ${days} day${days === 1 ? '' : 's'}`, tone: 'bg-pending-soft text-pending-foreground' };
  return { text: `In ${days} days`, tone: 'bg-brand-navy-soft text-brand-navy' };
}

function timeOfDayGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function ProfileAvatar({ avatarUrl, name, size = 'size-10', textSize = 'text-xs' }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const initials = (name || 'SK')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${size} shrink-0 rounded-full object-cover`}
      />
    );
  }

  return (
    <div className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-brand-navy-solid ${textSize} font-semibold text-brand-navy-solid-foreground shadow-xs`}>
      {initials}
    </div>
  );
}

/** Avatar wrapped in a circular profile-strength ring, with the % pill at the bottom centre. */
function ProfileStrengthAvatar({ avatarUrl, name, pct = 0 }) {
  const size = 84;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const complete = clamped === 100;

  return (
    <div
      className="relative shrink-0 self-start"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Profile strength ${clamped}%`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
          className={`transition-[stroke-dashoffset] duration-700 ease-out ${complete ? 'stroke-verified' : 'stroke-brand-amber'}`}
        />
      </svg>
      <div className="absolute inset-[8px]">
        <ProfileAvatar avatarUrl={avatarUrl} name={name} size="size-full" textSize="text-lg" />
      </div>
      <span
        className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full px-1.5 py-px text-xs font-semibold tabular-nums leading-4 ring-2 ring-card ${
          complete ? 'bg-verified text-white' : 'bg-brand-amber text-brand-amber-on-solid'
        }`}
      >
        {clamped}%
      </span>
    </div>
  );
}

export default function DashboardView({
  user,
  wishlist = [],
  properties = [],
  onNavigate,
  onViewProperty,
  onContact,
  onToggleWishlist,
  onOpenShare,
  onUpdateProfile,
  onLogout,
  activeTab = 'overview',
  setActiveTab,
}) {
  const { contact, preferred_cities: settingsCities, asset_groups: assetGroups, budget_ranges: budgetRanges, bidding_portals: biddingPortals } = useSiteSettings();
  const hotlineLink = telHref(contact);
  const whatsappLink = whatsappHref(contact);
  const [profileName, setProfileName] = useState(user?.isLoggedIn ? user.name : '');
  const [profileEmail, setProfileEmail] = useState(user?.isLoggedIn ? user.email : '');
  const [profilePhone, setProfilePhone] = useState(user?.isLoggedIn ? user.phone : '');
  const [profileCities, setProfileCities] = useState(() => parseCities(user?.city));
  const [preferredAssetType, setPreferredAssetType] = useState(user?.preferredAssetType || '');
  const [preferredBudget, setPreferredBudget] = useState(user?.preferredBudget || '');

  useEffect(() => {
    setProfileName(user?.isLoggedIn ? user.name || '' : '');
    setProfileEmail(user?.isLoggedIn ? user.email || '' : '');
    setProfilePhone(user?.isLoggedIn ? user.phone || '' : '');
    setProfileCities(parseCities(user?.city));
    setPreferredAssetType(user?.preferredAssetType || '');
    setPreferredBudget(user?.preferredBudget || '');
  }, [user]);

  const savedProperties = (properties || []).filter((p) => (wishlist || []).includes(p.id));
  const currentTab = ['overview', 'profile', 'saved', 'support'].includes(activeTab) ? activeTab : 'overview';
  const missingContact = Boolean(user?.isLoggedIn && (!user?.phone || !user?.city));

  const navItems = [
    {
      id: 'overview',
      label: 'Account Overview',
      description: 'Activity & verification status',
      icon: 'dashboard',
    },
    {
      id: 'profile',
      label: 'Profile & Preferences',
      description: 'Contact & buyer criteria',
      icon: 'person_outline',
      attention: missingContact,
    },
    {
      id: 'saved',
      label: 'Saved Properties',
      description: 'Tracked auction watchlist',
      icon: 'bookmark_border',
    },
    {
      id: 'support',
      label: 'Advisory Desk',
      description: 'Legal & inspection support',
      icon: 'call',
    },
  ];

  const handleProfileSubmit = (e) => {
    e.preventDefault();
    onUpdateProfile?.({
      name: profileName,
      email: profileEmail,
      phone: profilePhone,
      city: joinCities(profileCities),
      preferredAssetType,
      preferredBudget,
    });
  };

  const preferredCities = parseCities(user?.city);
  const citySuggestions = [
    ...(properties || []).map((p) => p.district).filter(Boolean),
    ...(settingsCities || []),
  ];

  const firstName = user?.isLoggedIn ? (user.name || '').trim().split(/\s+/)[0] : '';

  const profileChecklist = [
    { label: 'Name', done: Boolean(user?.name) },
    { label: 'Email', done: Boolean(user?.email) },
    { label: 'Phone', done: Boolean(user?.phone) },
    { label: 'Location', done: Boolean(user?.city) },
  ];
  const completedCount = user?.isLoggedIn ? profileChecklist.filter((c) => c.done).length : 0;
  const completionPct = Math.round((completedCount / profileChecklist.length) * 100);
  const missingItems = profileChecklist.filter((c) => !c.done);

  const criteriaItems = [
    {
      label: preferredCities.length > 1 ? `Locations (${preferredCities.length})` : 'Location',
      value: preferredCities.length ? preferredCities.join(', ') : 'Not set',
      icon: 'room',
      empty: preferredCities.length === 0,
      wrap: true,
    },
    {
      label: 'Asset type',
      value: user?.preferredAssetType === 'All' ? 'All types' : user?.preferredAssetType || 'Not set',
      icon: 'apartment',
      empty: !user?.preferredAssetType,
    },
    { label: 'Budget', value: user?.preferredBudget || 'Not set', icon: 'currency_rupee', tabular: true, empty: !user?.preferredBudget },
  ];

  const upcomingSaved = [...savedProperties]
    .sort((a, b) => {
      const ax = a.auctionEnd ?? Number.MAX_SAFE_INTEGER;
      const bx = b.auctionEnd ?? Number.MAX_SAFE_INTEGER;
      return ax - bx;
    })
    .slice(0, 3);

  return (
    <div className="bg-background text-foreground grid lg:grid-cols-[256px_1fr] lg:h-[calc(100dvh-3rem)] lg:overflow-hidden">
      {/* Left Vertical Navigation Sidebar */}
      <aside className="border-b lg:border-b-0 lg:border-r border-sidebar-border bg-sidebar-bg flex flex-col justify-between lg:h-full lg:overflow-hidden">
        <div className="p-3.5 space-y-3">
          <nav aria-label="Profile navigation" className="space-y-1">
            {navItems.map((item) => {
              const active = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab?.(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                    active
                      ? 'bg-sidebar-item-active-bg font-semibold text-sidebar-item-active-fg shadow-xs'
                      : 'font-medium text-muted-foreground hover:bg-sidebar-item-hover hover:text-foreground'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`material-icons-outlined size-4 shrink-0 ${
                        active ? 'text-sidebar-item-active-fg' : 'text-brand-dusty-hover'
                      }`}
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.attention && (
                    <span
                      aria-label="Action needed"
                      className="shrink-0 size-2 rounded-full bg-brand-amber"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Footer */}
        <div className="border-t border-sidebar-border bg-card-subtle/60 p-3.5 space-y-3">
          <div className="flex items-center gap-2.5 px-1">
            <ProfileAvatar avatarUrl={user?.avatarUrl} name={user?.isLoggedIn ? user.name : 'Guest'} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground truncate">
                {user?.isLoggedIn ? user.name : 'Guest Buyer'}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {user?.isLoggedIn ? user.email || 'SARFAESI Bidder' : 'Guest Session'}
              </p>
            </div>
          </div>

          {user?.isLoggedIn && onLogout && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onLogout}
              className="w-full justify-start gap-2 text-xs text-muted-foreground hover:bg-destructive-soft hover:text-destructive"
            >
              <span className="material-icons-outlined size-3.5" aria-hidden="true">logout</span>
              Log out
            </Button>
          )}
        </div>
      </aside>

      {/* Main Scrollable Content */}
      <section className="min-w-0 lg:h-full lg:overflow-y-auto p-5 sm:p-8 space-y-6">
        {currentTab === 'overview' && (
          <div className="mx-auto max-w-6xl space-y-6">
            {/* Greeting header */}
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-foreground">
                  {firstName ? `${timeOfDayGreeting()}, ${firstName}` : 'Account Overview'}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Your watchlist, buying criteria and advisory desk in one place.
                </p>
              </div>
              <Button size="sm" onClick={() => onNavigate('auctions')}>
                <span className="material-icons-outlined size-3.5" aria-hidden="true">search</span>
                Explore Auctions
              </Button>
            </div>

            {/* Identity + Advisory */}
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="fintech-card flex flex-col gap-4 p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <ProfileStrengthAvatar
                    avatarUrl={user?.avatarUrl}
                    name={user?.isLoggedIn ? user.name : 'Guest'}
                    pct={completionPct}
                  />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg font-semibold text-foreground truncate">
                            {user?.isLoggedIn ? user.name : 'Guest Buyer'}
                          </h2>
                          <Badge variant={user?.isLoggedIn ? (missingContact ? 'pending' : 'verified') : 'neutral'} className="gap-1 text-xs">
                            <span className="material-icons-outlined size-3" aria-hidden="true">
                              {user?.isLoggedIn && !missingContact ? 'verified' : 'error_outline'}
                            </span>
                            {user?.isLoggedIn ? (missingContact ? 'Profile incomplete' : 'Verified bidder') : 'Guest session'}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground truncate">
                          {user?.isLoggedIn ? user.email || 'SARFAESI Bidder' : 'Sign in to save listings and get matched'}
                        </p>
                      </div>
                      <Button variant="soft" size="xs" onClick={() => setActiveTab?.('profile')}>
                        <span className="material-icons-outlined size-3" aria-hidden="true">edit</span>
                        Edit profile
                      </Button>
                    </div>

                    <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                      <div className="flex items-center gap-1.5">
                        <dt className="sr-only">Phone</dt>
                        <span className="material-icons-outlined size-4 text-muted-foreground" aria-hidden="true">phone</span>
                        <dd className={`tabular-nums ${user?.phone ? 'text-foreground' : 'text-muted-foreground italic'}`}>
                          {user?.phone || 'Add phone'}
                        </dd>
                      </div>
                    </dl>

                    {user?.isLoggedIn && missingItems.length > 0 && (
                      <p className="text-xs text-pending-foreground">
                        Add {missingItems.map((m) => m.label.toLowerCase()).join(', ')} so advisors can alert you to matching auctions.
                      </p>
                    )}
                  </div>
                </div>

                {/* Buying criteria (inline) */}
                <div className="rounded-lg bg-card-subtle">
                  <div className="flex items-center justify-between gap-3 px-3.5 pt-3">
                    <h3 className="text-sm font-semibold text-foreground">
                      Buying criteria
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab?.('profile')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
                    >
                      <span className="material-icons-outlined size-3" aria-hidden="true">tune</span>
                      Adjust
                    </button>
                  </div>
                  <dl className="grid grid-cols-1 divide-y divide-border sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:divide-x sm:divide-y-0">
                    {criteriaItems.map((item) => (
                      <div key={item.label} className="flex min-w-0 items-center gap-2.5 px-3.5 py-3">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-brand-navy-soft text-brand-navy">
                          <span className="material-icons-outlined size-4" aria-hidden="true">{item.icon}</span>
                        </span>
                        <div className="min-w-0">
                          <dt className="text-xs font-medium text-muted-foreground">{item.label}</dt>
                          <dd
                            className={`${item.wrap ? 'line-clamp-2 leading-snug' : 'truncate'} text-sm font-semibold ${item.empty ? 'text-muted-foreground' : 'text-foreground'} ${item.tabular ? 'tabular-nums' : ''}`}
                            title={item.value}
                          >
                            {item.value}
                          </dd>
                        </div>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>

              {/* Advisory desk */}
              <div className="flex flex-col justify-between gap-4 rounded-lg bg-brand-navy-solid p-5 text-brand-navy-solid-foreground shadow-card">
                <div className="space-y-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium opacity-80">
                    <span className="fintech-badge-dot text-verified" aria-hidden="true" />
                    Advisory desk online
                  </span>
                  <p className="font-serif text-lg leading-snug">Need a second look before you bid?</p>
                  <p className="text-xs leading-relaxed opacity-80">
                    Title checks, site inspections and EMD scheduling with our legal desk.
                  </p>
                </div>
                <div className="space-y-2">
                  <a
                    href={hotlineLink || undefined}
                    className="flex items-center justify-center gap-2 rounded-md bg-brand-amber px-3 py-2 text-sm font-semibold text-brand-amber-on-solid tabular-nums transition-[filter] hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-amber focus-visible:ring-offset-2 focus-visible:ring-offset-brand-navy-solid"
                  >
                    <span className="material-icons-outlined size-4" aria-hidden="true">call</span>
                    {contact.hotline_display}
                  </a>
                  <a
                    href={whatsappLink || undefined}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium ring-1 ring-inset ring-current/30 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="material-icons-outlined size-4" aria-hidden="true">chat_bubble_outline</span>
                    WhatsApp us
                  </a>
                </div>
              </div>
            </div>

            {/* Watchlist preview */}
            <div className="fintech-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 sm:px-6">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-foreground">Upcoming on your watchlist</h2>
                  <Badge variant={savedProperties.length > 0 ? 'info' : 'neutral'} className="tabular-nums text-xs">
                    {savedProperties.length}
                  </Badge>
                </div>
                {savedProperties.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab?.('saved')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    View all
                    <span className="material-icons-outlined size-3.5" aria-hidden="true">arrow_forward</span>
                  </button>
                )}
              </div>

              {upcomingSaved.length > 0 ? (
                <ul className="mt-3 divide-y divide-border">
                  {upcomingSaved.map((p) => {
                    const countdown = auctionCountdown(p.daysAhead);
                    const dateLabel = formatAuctionDate(p.auctionDateIso);
                    return (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() => onViewProperty?.(p)}
                          className="flex w-full items-center gap-3 sm:gap-4 px-5 py-3.5 text-left transition-colors hover:bg-surface-hover cursor-pointer sm:px-6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                        >
                          <img
                            src={p.images?.[0] || '/placeholder.svg'}
                            alt=""
                            loading="lazy"
                            className="size-11 sm:size-14 shrink-0 rounded-md bg-muted object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-foreground">{p.title}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {p.locality} · {p.bank}
                            </p>
                          </div>
                          <div className="hidden shrink-0 text-right sm:block">
                            <p className="text-sm font-semibold tabular-nums text-foreground">
                              {formatIndianNumber(p.reserve, { currency: true })}
                            </p>
                            <p className="text-xs text-muted-foreground">Reserve price</p>
                          </div>
                          <div className="shrink-0 text-right sm:w-28">
                            {countdown ? (
                              <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${countdown.tone}`}>
                                {countdown.text}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">Date TBA</span>
                            )}
                            {dateLabel && <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">{dateLabel}</p>}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="flex flex-col items-center gap-3 px-5 py-10 text-center">
                  <span className="flex size-11 items-center justify-center rounded-full bg-brand-beige text-brand-beige-foreground">
                    <span className="material-icons-outlined size-5" aria-hidden="true">bookmark_border</span>
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-foreground">Nothing saved yet</p>
                    <p className="text-xs text-muted-foreground">
                      Save verified listings to track reserve prices and auction dates here.
                    </p>
                  </div>
                  <Button size="sm" onClick={() => onNavigate('auctions')}>Browse listings</Button>
                </div>
              )}
              {upcomingSaved.length > 0 && <div className="h-2" />}
            </div>
          </div>
        )}

        {currentTab === 'profile' && (
          <div className="space-y-5">
            <div className="fintech-section-header flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-foreground">
                  Profile &amp; Buyer Preferences
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Keep your contact details and location up to date for auction alerts and site visits.
                </p>
              </div>
              <Badge variant={user?.isLoggedIn ? 'verified' : 'neutral'} className="gap-1.5 shrink-0">
                <span className="material-icons-outlined size-3.5" aria-hidden="true">verified_user</span>
                {user?.isLoggedIn ? 'SARFAESI Bidder' : 'Guest Profile'}
              </Badge>
            </div>

            <Card className="py-0 gap-0 overflow-hidden">
              <div className="fintech-toolbar flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-7 items-center justify-center rounded-md border border-brand-dusty-border bg-brand-dusty-soft text-brand-dusty-hover">
                    <span className="material-icons-outlined size-4" aria-hidden="true">person_outline</span>
                  </span>
                  <span className="text-sm font-semibold text-foreground">Identity &amp; Auction Mandate</span>
                </div>
                <Badge variant="beige" className="text-xs">
                  {savedProperties.length} Saved
                </Badge>
              </div>

              <CardContent className="p-5 sm:p-6 space-y-5">
                {missingContact && (
                  <div className="rounded-lg border border-pending-border bg-pending-soft px-4 py-3 text-xs text-pending-foreground">
                    Please complete your <strong>Phone Number</strong> and <strong>Location (City / District)</strong> so advisors can reach you for matching auctions.
                  </div>
                )}

                <form onSubmit={handleProfileSubmit} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-name">Full Name</Label>
                      <Input
                        id="prof-name"
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        placeholder="Your legal name"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-email">Email Address</Label>
                      <Input
                        id="prof-email"
                        type="email"
                        value={profileEmail}
                        onChange={(e) => setProfileEmail(e.target.value)}
                        placeholder="you@example.com"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-phone">Phone Number</Label>
                      <PhoneInput
                        id="prof-phone"
                        value={profilePhone}
                        onChange={setProfilePhone}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <Label htmlFor="prof-city">Preferred Locations (City / District)</Label>
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {profileCities.length}/{MAX_PREFERRED_CITIES}
                        </span>
                      </div>
                      <CityMultiInput
                        id="prof-city"
                        value={profileCities}
                        onChange={setProfileCities}
                        suggestions={citySuggestions}
                        placeholder="e.g. Chennai, Madurai — press Enter to add"
                      />
                      <p className="text-xs text-muted-foreground">
                        Add up to {MAX_PREFERRED_CITIES} cities. You'll be matched with auctions in any of them.
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg border border-border bg-card-subtle p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-asset">Preferred Asset Type</Label>
                      <select
                        id="prof-asset"
                        value={preferredAssetType}
                        onChange={(e) => setPreferredAssetType(e.target.value)}
                        className="flex h-9 w-full rounded-md border-0 bg-secondary/75 text-foreground px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-secondary/80"
                      >
                        <option value="">Select asset type</option>
                        <option value="All">All asset types</option>
                        {assetGroups.map((g) => (
                          <option key={g.id} value={g.label}>{g.label}</option>
                        ))}
                        {preferredAssetType && preferredAssetType !== 'All' && !assetGroups.some((g) => g.label === preferredAssetType) && (
                          <option value={preferredAssetType}>{preferredAssetType}</option>
                        )}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-budget">Target Reserve Budget</Label>
                      <select
                        id="prof-budget"
                        value={preferredBudget}
                        onChange={(e) => setPreferredBudget(e.target.value)}
                        className="flex h-9 w-full rounded-md border-0 bg-secondary/75 text-foreground px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-secondary/80"
                      >
                        <option value="">Select budget</option>
                        {budgetRanges.map((b) => (
                          <option key={b.id} value={b.label}>{b.label}</option>
                        ))}
                        {preferredBudget && !budgetRanges.some((b) => b.label === preferredBudget) && (
                          <option value={preferredBudget}>{preferredBudget}</option>
                        )}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-border">
                    <p className="text-xs text-muted-foreground">
                      Saved listings: <span className="font-semibold tabular-nums text-foreground">{savedProperties.length}</span>
                    </p>
                    <Button type="submit">
                      <span className="material-icons-outlined size-3.5" aria-hidden="true">check</span>
                      Save Profile
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}

        {currentTab === 'saved' && (
          <div className="space-y-5">
            <div className="fintech-section-header flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-foreground">
                    Saved Properties
                  </h1>
                  <Badge variant={savedProperties.length > 0 ? 'info' : 'neutral'} className="tabular-nums">
                    {savedProperties.length}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  Track reserve prices, EMD deadlines, and inspection dates for shortlisted properties.
                </p>
              </div>
              <Button variant="soft" size="sm" onClick={() => onNavigate('auctions')}>
                <span className="material-icons-outlined size-3.5" aria-hidden="true">search</span>
                Browse Listings
              </Button>
            </div>

            {savedProperties.length > 0 ? (
              <div className="grid gap-5 md:grid-cols-2">
                {savedProperties.map((p) => (
                  <PropertyCard
                    key={p.id}
                    property={p}
                    onView={onViewProperty}
                    onContact={onContact}
                    onShare={onOpenShare}
                    isWishlisted={true}
                    onToggleWishlist={onToggleWishlist}
                  />
                ))}
              </div>
            ) : (
              <Card variant="subtle" className="p-10 text-center space-y-3">
                <span className="mx-auto flex size-12 items-center justify-center rounded-full border border-brand-beige-border bg-brand-beige text-brand-beige-foreground">
                  <span className="material-icons-outlined size-5" aria-hidden="true">favorite_border</span>
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">No saved properties yet</p>
                  <p className="text-xs text-muted-foreground max-w-md mx-auto">
                    Save any verified auction listing to monitor reserve prices and auction dates here.
                  </p>
                </div>
                <Button size="sm" onClick={() => onNavigate('auctions')}>
                  Browse Verified Listings
                </Button>
              </Card>
            )}
          </div>
        )}

        {currentTab === 'support' && (
          <div className="space-y-5">
            <div className="fintech-section-header flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-foreground">
                  Skandaxis Advisory Desk
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Legal scrutiny, EMD scheduling, and accompanied site visit coordination.
                </p>
              </div>
              <Badge variant="verified" className="gap-1.5">
                <span className="fintech-badge-dot" aria-hidden="true" />
                Advisory Online
              </Badge>
            </div>

            <Card className="py-0 gap-0 overflow-hidden">
              <div className="fintech-toolbar flex items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-7 items-center justify-center rounded-md border border-brand-navy-border bg-brand-navy-soft text-brand-navy">
                    <span className="material-icons-outlined size-4" aria-hidden="true">call</span>
                  </span>
                  <span className="text-sm font-semibold text-foreground">Direct Bidder Facilitation</span>
                </div>
                <Badge variant="beige" className="text-xs">SARFAESI &amp; DRT</Badge>
              </div>
              <CardContent className="p-5 sm:p-6 space-y-5">
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Speak with our legal and inspection desk for assistance on any published SARFAESI or
                  DRT auction notice, EMD deadlines, or physical property inspection.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-lg border border-brand-navy-border/75 bg-brand-navy-soft/60 p-3.5 space-y-1">
                    <p className="text-xs font-semibold text-brand-navy">Legal Title &amp; EC</p>
                    <p className="text-xs text-muted-foreground">30-year encumbrance &amp; litigation review before bidding.</p>
                  </div>
                  <div className="rounded-lg border border-brand-dusty-border/80 bg-brand-dusty-soft/80 p-3.5 space-y-1">
                    <p className="text-xs font-semibold text-indigo-foreground">Site Inspections</p>
                    <p className="text-xs text-muted-foreground">Bank-branch coordinated physical visits prior to EMD close.</p>
                  </div>
                  <div className="rounded-lg border border-brand-beige-border bg-brand-beige/75 p-3.5 space-y-1">
                    <p className="text-xs font-semibold text-brand-beige-foreground">Portal Bidding</p>
                    <p className="text-xs text-muted-foreground">Step-by-step readiness for {portalsLabel(biddingPortals, ', ')}.</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Button asChild>
                    <a href={hotlineLink || undefined} className="tabular-nums">
                      <span className="material-icons-outlined size-4" aria-hidden="true">call</span>
                      Call {contact.hotline_display}
                    </a>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    className="border-verified-border bg-verified-soft/70 text-verified-foreground hover:bg-verified-soft-hover/70"
                  >
                    <a
                      href={whatsappLink || undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span className="material-icons-outlined size-4" aria-hidden="true">chat_bubble_outline</span>
                      WhatsApp Advisory Desk
                    </a>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </section>
    </div>
  );
}
