import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PhoneInput } from '@/components/ui/phone-input';
import PropertyCard from '../components/PropertyCard';

function ProfileAvatar({ avatarUrl, name }) {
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
        className="size-10 shrink-0 rounded-full object-cover border border-brand-navy-border"
      />
    );
  }

  return (
    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-navy-solid text-xs font-semibold text-brand-navy-solid-foreground shadow-xs">
      {initials}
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
  const [profileName, setProfileName] = useState(user?.isLoggedIn ? user.name : '');
  const [profileEmail, setProfileEmail] = useState(user?.isLoggedIn ? user.email : '');
  const [profilePhone, setProfilePhone] = useState(user?.isLoggedIn ? user.phone : '');
  const [profileCity, setProfileCity] = useState(user?.city || '');
  const [preferredAssetType, setPreferredAssetType] = useState(user?.preferredAssetType || 'Residential');
  const [preferredBudget, setPreferredBudget] = useState(user?.preferredBudget || '₹25L – ₹75L');

  useEffect(() => {
    setProfileName(user?.isLoggedIn ? user.name || '' : '');
    setProfileEmail(user?.isLoggedIn ? user.email || '' : '');
    setProfilePhone(user?.isLoggedIn ? user.phone || '' : '');
    setProfileCity(user?.city || '');
    setPreferredAssetType(user?.preferredAssetType || 'Residential');
    setPreferredBudget(user?.preferredBudget || '₹25L – ₹75L');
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
      count: savedProperties.length,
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
      city: profileCity,
      preferredAssetType,
      preferredBudget,
    });
  };

  const overviewStats = [
    {
      label: 'Saved Listings',
      value: savedProperties.length,
      helper: 'View tracked auction watchlist',
      icon: 'bookmark_border',
      iconTone: 'border-brand-navy-border bg-brand-navy-soft text-brand-navy',
      cardAccent: 'hover:border-brand-navy-border',
      targetTab: 'saved',
    },
    {
      label: 'Account Status',
      value: user?.isLoggedIn ? 'Signed In' : 'Guest Session',
      helper: missingContact ? 'Complete phone & location details' : 'Manage bidder profile & criteria',
      icon: 'verified_user',
      iconTone: user?.isLoggedIn && !missingContact
        ? 'border-verified-border bg-verified-soft text-verified'
        : 'border-brand-amber-border bg-brand-amber-soft text-brand-amber-foreground',
      cardAccent: user?.isLoggedIn && !missingContact ? 'hover:border-verified-border' : 'hover:border-brand-amber-border',
      badgeText: user?.isLoggedIn ? (missingContact ? 'Incomplete' : 'Verified') : 'Guest',
      badgeVariant: user?.isLoggedIn ? (missingContact ? 'pending' : 'verified') : 'neutral',
      targetTab: 'profile',
    },
    {
      label: 'Advisory Hotline',
      value: '1800 - 202 - SKANDX',
      helper: 'Direct legal & site inspection desk',
      icon: 'call',
      iconTone: 'border-brand-beige-border bg-brand-beige text-brand-beige-foreground',
      cardAccent: 'hover:border-brand-dusty-border',
      targetTab: 'support',
    },
  ];

  const criteriaTiles = [
    {
      label: 'Preferred Location',
      value: user?.city || 'Not set',
      icon: 'room',
      surfaceClass: 'border-brand-navy-border/75 bg-brand-navy-soft/65',
      iconClass: 'bg-card border-brand-navy-border text-brand-navy',
    },
    {
      label: 'Contact Phone',
      value: user?.phone || 'Not set',
      icon: 'phone',
      surfaceClass: 'border-brand-dusty-border/80 bg-brand-dusty-soft/80',
      iconClass: 'bg-card border-brand-dusty-border text-brand-dusty-hover',
      tabular: true,
    },
    {
      label: 'Asset Category',
      value: preferredAssetType,
      icon: 'apartment',
      surfaceClass: 'border-brand-beige-border bg-brand-beige/70',
      iconClass: 'bg-card border-brand-beige-border text-brand-beige-foreground',
    },
    {
      label: 'Target Budget',
      value: preferredBudget,
      icon: 'currency_rupee',
      surfaceClass: 'border-brand-amber-border/80 bg-brand-amber-soft/80',
      iconClass: 'bg-card border-brand-amber-border text-brand-amber-foreground',
      tabular: true,
    },
  ];

  return (
    <div className="bg-background text-foreground grid lg:grid-cols-[256px_1fr] lg:h-[calc(100dvh-3rem)] lg:overflow-hidden">
      {/* Left Vertical Navigation Sidebar */}
      <aside className="border-b lg:border-b-0 lg:border-r border-sidebar-border bg-sidebar-bg flex flex-col justify-between lg:h-full lg:overflow-hidden">
        <div className="p-3.5 space-y-3">
          <div className="flex items-center justify-between px-2 pt-1">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              Buyer Account
            </p>
            <span className="inline-flex size-2 rounded-full bg-verified" aria-hidden="true" />
          </div>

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
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-primary"
                    />
                  )}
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
                  {typeof item.count === 'number' && (
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums border ${
                        item.count > 0
                          ? 'border-brand-navy-border bg-brand-navy-soft text-brand-navy'
                          : 'border-neutral-border bg-neutral-soft text-neutral-foreground'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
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
              <p className="text-xs font-semibold text-foreground truncate">
                {user?.isLoggedIn ? user.name : 'Guest Buyer'}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                {user?.isLoggedIn ? user.email || 'SARFAESI Bidder' : 'Guest Session'}
              </p>
            </div>
          </div>

          {(user?.city || user?.phone) && (
            <div className="rounded-lg border border-border bg-card px-2.5 py-2 space-y-1 text-[11px] text-muted-foreground">
              {user?.city && (
                <p className="flex items-center gap-1.5 truncate">
                  <span className="material-icons-outlined size-3 shrink-0 text-brand-navy" aria-hidden="true">room</span>
                  <span className="truncate text-foreground/90">{user.city}</span>
                </p>
              )}
              {user?.phone && (
                <p className="flex items-center gap-1.5 tabular-nums truncate">
                  <span className="material-icons-outlined size-3 shrink-0 text-brand-dusty-hover" aria-hidden="true">phone</span>
                  <span className="truncate text-foreground/90">{user.phone}</span>
                </p>
              )}
            </div>
          )}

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
          <div className="space-y-6">
            <div className="fintech-section-header flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-foreground mb-1">
                  Buyer Portal / Overview
                </p>
                <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-foreground">
                  Account Overview
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Monitor your saved auction watchlist, bidder criteria, and advisor access.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={user?.isLoggedIn ? 'verified' : 'neutral'} className="gap-1.5">
                  <span className="fintech-badge-dot" aria-hidden="true" />
                  {user?.isLoggedIn ? 'SARFAESI Bidder' : 'Guest Session'}
                </Badge>
                <Button size="sm" onClick={() => onNavigate('auctions')}>
                  <span className="material-icons-outlined size-3.5" aria-hidden="true">search</span>
                  Explore Auctions
                </Button>
              </div>
            </div>

            {missingContact && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-pending-border bg-pending-soft px-4 py-3 text-xs text-pending-foreground">
                <p>
                  Complete your <strong>Phone Number</strong> and <strong>Location (City / District)</strong> so advisors can notify you for matching auctions.
                </p>
                <Button variant="amber" size="xs" onClick={() => setActiveTab?.('profile')}>
                  Complete Profile
                </Button>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-3">
              {overviewStats.map((stat) => (
                <button
                  key={stat.label}
                  type="button"
                  onClick={() => setActiveTab?.(stat.targetTab)}
                  className={`fintech-kpi-card group flex cursor-pointer flex-col justify-between gap-3 p-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${stat.cardAccent}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {stat.label}
                    </p>
                    <span
                      className={`flex size-8 shrink-0 items-center justify-center rounded-lg border ${stat.iconTone}`}
                    >
                      <span className="material-icons-outlined size-4" aria-hidden="true">{stat.icon}</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <p
                      className={`tabular-nums tracking-tight text-foreground ${
                        typeof stat.value === 'number'
                          ? 'font-serif text-3xl font-semibold'
                          : 'text-base sm:text-lg font-semibold'
                      }`}
                    >
                      {stat.value}
                    </p>
                    {stat.badgeText && (
                      <Badge variant={stat.badgeVariant} className="text-[10px]">
                        {stat.badgeText}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] text-muted-foreground truncate">
                      {stat.helper}
                    </span>
                    <span
                      className="material-icons-outlined size-3.5 shrink-0 text-muted-foreground opacity-65 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary group-hover:opacity-100"
                      aria-hidden="true"
                    >
                      north_east
                    </span>
                  </div>
                </button>
              ))}
            </div>

            <Card className="py-0 gap-0 overflow-hidden">
              <div className="fintech-toolbar flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-7 items-center justify-center rounded-md border border-brand-navy-border bg-brand-navy-soft text-brand-navy">
                    <span className="material-icons-outlined size-4" aria-hidden="true">tune</span>
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-foreground">Buyer Criteria Summary</h2>
                    <p className="text-[11px] text-muted-foreground">
                      Used by SKANDX advisors to match verified bank notices
                    </p>
                  </div>
                </div>
                <Button variant="soft" size="xs" onClick={() => setActiveTab?.('profile')}>
                  <span className="material-icons-outlined size-3" aria-hidden="true">edit</span>
                  Edit Criteria
                </Button>
              </div>
              <CardContent className="p-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                  {criteriaTiles.map((tile) => (
                    <div
                      key={tile.label}
                      className={`rounded-lg border p-3.5 flex items-start gap-3 ${tile.surfaceClass}`}
                    >
                      <span
                        className={`flex size-8 shrink-0 items-center justify-center rounded-md border shadow-xs ${tile.iconClass}`}
                      >
                        <span className="material-icons-outlined size-4" aria-hidden="true">{tile.icon}</span>
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-[11px] font-medium text-muted-foreground">{tile.label}</p>
                        <p
                          className={`text-sm font-semibold text-foreground truncate ${
                            tile.tabular ? 'tabular-nums' : ''
                          }`}
                          title={tile.value}
                        >
                          {tile.value}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {currentTab === 'profile' && (
          <div className="space-y-5">
            <div className="fintech-section-header flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-foreground mb-1">
                  Buyer Portal / Preferences
                </p>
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
                <Badge variant="beige" className="text-[10px]">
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
                      <Label htmlFor="prof-city">Location (City / District)</Label>
                      <Input
                        id="prof-city"
                        value={profileCity}
                        onChange={(e) => setProfileCity(e.target.value)}
                        placeholder="e.g. Chennai, Bengaluru, Mumbai"
                      />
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
                        <option value="All">All Asset Types</option>
                        <option value="Residential">Residential (Flats / Villas)</option>
                        <option value="Commercial">Commercial / Office</option>
                        <option value="Industrial">Industrial Shed / Land</option>
                        <option value="Agricultural">Agricultural / Farm Plot</option>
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
                        <option value="Under ₹25L">Under ₹25 Lakhs</option>
                        <option value="₹25L – ₹75L">₹25 Lakhs – ₹75 Lakhs</option>
                        <option value="₹75L – ₹2 Cr">₹75 Lakhs – ₹2 Cr</option>
                        <option value="Above ₹2 Cr">Above ₹2 Cr</option>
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
                <p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-foreground mb-1">
                  Buyer Portal / Watchlist
                </p>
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
                <p className="text-[11px] font-semibold uppercase tracking-widest text-indigo-foreground mb-1">
                  Buyer Portal / Support
                </p>
                <h1 className="font-serif text-2xl sm:text-3xl font-medium tracking-tight text-foreground">
                  SKANDX Advisory Desk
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
                <Badge variant="beige" className="text-[10px]">SARFAESI &amp; DRT</Badge>
              </div>
              <CardContent className="p-5 sm:p-6 space-y-5">
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Speak with our legal and inspection desk for assistance on any published SARFAESI or
                  DRT auction notice, EMD deadlines, or physical property inspection.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-lg border border-brand-navy-border/75 bg-brand-navy-soft/60 p-3.5 space-y-1">
                    <p className="text-xs font-semibold text-brand-navy">Legal Title &amp; EC</p>
                    <p className="text-[11px] text-muted-foreground">30-year encumbrance &amp; litigation review before bidding.</p>
                  </div>
                  <div className="rounded-lg border border-brand-dusty-border/80 bg-brand-dusty-soft/80 p-3.5 space-y-1">
                    <p className="text-xs font-semibold text-indigo-foreground">Site Inspections</p>
                    <p className="text-[11px] text-muted-foreground">Bank-branch coordinated physical visits prior to EMD close.</p>
                  </div>
                  <div className="rounded-lg border border-brand-beige-border bg-brand-beige/75 p-3.5 space-y-1">
                    <p className="text-xs font-semibold text-brand-beige-foreground">Portal Bidding</p>
                    <p className="text-[11px] text-muted-foreground">Step-by-step readiness for e-Bikray, IBAPI &amp; MSTC.</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Button asChild>
                    <a href="tel:18002027526" className="tabular-nums">
                      <span className="material-icons-outlined size-4" aria-hidden="true">call</span>
                      Call 1800 - 202 - SKANDX
                    </a>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    className="border-verified-border bg-verified-soft/70 text-verified-foreground hover:bg-verified-soft-hover/70"
                  >
                    <a
                      href="https://api.whatsapp.com/send?phone=919176011223&text=Hello%20SKANDX%20Advisory%20Desk%2C%20I%20would%20like%20assistance%20with%20an%20auction%20listing."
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
