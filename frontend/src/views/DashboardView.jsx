import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
        className="size-12 shrink-0 rounded-full object-cover border border-border"
      />
    );
  }

  return (
    <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-foreground border border-border">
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

  return (
    <div className="bg-background text-foreground grid lg:grid-cols-[256px_1fr] lg:h-[calc(100dvh-3rem)] lg:overflow-hidden">
      {/* Left Vertical Navigation Sidebar (Locked / Non-folding) */}
      <aside className="border-b lg:border-b-0 lg:border-r border-border bg-card flex flex-col justify-between lg:h-full lg:overflow-hidden">
        <div className="p-3 space-y-3">
          <div className="px-2 pt-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Buyer Account
            </p>
          </div>

          {/* Vertical Navigation */}
          <nav aria-label="Profile navigation" className="space-y-1">
            {navItems.map((item) => {
              const active = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab?.(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors ${
                    active
                      ? 'bg-secondary font-semibold text-foreground'
                      : 'font-medium text-muted-foreground hover:bg-secondary/50 hover:text-foreground'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`material-icons-outlined size-4 shrink-0 ${active ? 'text-foreground' : 'text-muted-foreground'}`}
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span className="shrink-0 rounded-full bg-background px-2 py-0.5 text-[11px] font-medium tabular-nums text-foreground border border-border">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Footer (Docked at bottom like AdminView) */}
        <div className="border-t border-border p-3 space-y-2.5">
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
            <div className="px-1 space-y-1 text-[11px] text-muted-foreground">
              {user?.city && (
                <p className="flex items-center gap-1.5 truncate">
                  <span className="material-icons-outlined size-3 shrink-0" aria-hidden="true">room</span>
                  <span className="truncate">{user.city}</span>
                </p>
              )}
              {user?.phone && (
                <p className="flex items-center gap-1.5 tabular-nums truncate">
                  <span className="material-icons-outlined size-3 shrink-0" aria-hidden="true">phone</span>
                  <span className="truncate">{user.phone}</span>
                </p>
              )}
            </div>
          )}

          {user?.isLoggedIn && onLogout && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onLogout}
              className="w-full justify-start gap-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <span className="material-icons-outlined size-3.5" aria-hidden="true">logout</span>
              Log out
            </Button>
          )}
        </div>
      </aside>

      {/* Main Scrollable Content */}
      <section className="min-w-0 lg:h-full lg:overflow-y-auto p-5 sm:p-8 space-y-5">
          {currentTab === 'profile' && (
            <Card>
              <CardHeader className="border-b border-border pb-4 flex flex-row items-center justify-between gap-3">
                <div>
                  <CardTitle className="font-serif text-xl font-medium">
                    Profile &amp; Buyer Preferences
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-1">
                    Keep your contact details and location up to date for auction alerts and site visits.
                  </p>
                </div>
                <Badge variant="outline" className="gap-1 text-verified border-verified-border bg-verified-soft shrink-0">
                  <span className="material-icons-outlined size-3.5" aria-hidden="true">verified_user</span>
                  SARFAESI Bidder
                </Badge>
              </CardHeader>
              <CardContent className="pt-5 space-y-5">
                {missingContact && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900">
                    Please complete your <strong>Phone Number</strong> and <strong>Location (City / District)</strong> so advisors can reach you for matching auctions.
                  </div>
                )}

                <form onSubmit={handleProfileSubmit} className="space-y-4">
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
                      <Input
                        id="prof-phone"
                        type="tel"
                        value={profilePhone}
                        onChange={(e) => setProfilePhone(e.target.value)}
                        placeholder="+91 98400 00000"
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-border">
                    <div className="space-y-1.5">
                      <Label htmlFor="prof-asset">Preferred Asset Type</Label>
                      <select
                        id="prof-asset"
                        value={preferredAssetType}
                        onChange={(e) => setPreferredAssetType(e.target.value)}
                        className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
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
                        className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        <option value="Under ₹25L">Under ₹25 Lakhs</option>
                        <option value="₹25L – ₹75L">₹25 Lakhs – ₹75 Lakhs</option>
                        <option value="₹75L – ₹2 Cr">₹75 Lakhs – ₹2 Cr</option>
                        <option value="Above ₹2 Cr">Above ₹2 Cr</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <p className="text-xs text-muted-foreground">
                      Saved listings: <span className="font-semibold text-foreground">{savedProperties.length}</span>
                    </p>
                    <Button type="submit">Save Profile</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {currentTab === 'saved' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-2xl font-medium text-foreground">
                  Saved Properties ({savedProperties.length})
                </h2>
                <Button variant="outline" size="sm" onClick={() => onNavigate('auctions')}>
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
                <Card className="p-10 text-center space-y-3">
                  <span className="material-icons-outlined mx-auto size-7 text-muted-foreground" aria-hidden="true">favorite_border</span>
                  <p className="text-sm font-medium text-foreground">No saved properties yet</p>
                  <p className="text-xs text-muted-foreground">
                    Save any verified auction listing to monitor reserve prices and auction dates here.
                  </p>
                  <Button size="sm" onClick={() => onNavigate('auctions')}>
                    Browse Verified Listings
                  </Button>
                </Card>
              )}
            </div>
          )}

          {currentTab === 'overview' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Card className="p-5">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">Saved Listings</p>
                  <p className="tabular-nums font-serif text-3xl font-semibold mt-1">{savedProperties.length}</p>
                </Card>
                <Card className="p-5">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">Account Status</p>
                  <p className="text-base font-semibold mt-1.5">
                    {user?.isLoggedIn ? 'Signed In' : 'Guest Session'}
                  </p>
                </Card>
                <Card className="p-5">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">Advisory Hotline</p>
                  <p className="tabular-nums text-base font-semibold mt-1.5">1800 - 202 - SKANDX</p>
                </Card>
              </div>
              <Card className="p-5 space-y-2 text-sm">
                <p className="font-medium text-foreground">Buyer Criteria Summary</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-muted-foreground">
                  <p>Location: <span className="text-foreground font-medium">{user?.city || 'Not set'}</span></p>
                  <p>Phone: <span className="text-foreground font-medium">{user?.phone || 'Not set'}</span></p>
                  <p>Asset Type: <span className="text-foreground font-medium">{preferredAssetType}</span></p>
                  <p>Budget: <span className="text-foreground font-medium">{preferredBudget}</span></p>
                </div>
              </Card>
            </div>
          )}

          {currentTab === 'support' && (
            <Card>
              <CardHeader>
                <CardTitle className="font-serif text-xl font-medium">SKANDX Advisory Desk</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm text-muted-foreground">
                <p>
                  Speak with our legal and inspection desk for assistance on any published SARFAESI or
                  DRT auction notice, EMD deadlines, or physical property inspection.
                </p>
                <Button asChild>
                  <a href="tel:18002027526" className="tabular-nums">
                    <span className="material-icons-outlined size-4" aria-hidden="true">call</span>
                    Call 1800 - 202 - SKANDX
                  </a>
                </Button>
              </CardContent>
            </Card>
          )}
        </section>
    </div>
  );
}
