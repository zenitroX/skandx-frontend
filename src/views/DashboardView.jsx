import React, { useState, useEffect } from 'react';
import { Heart, LogOut, PhoneCall, ShieldCheck, User } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import PropertyCard from '../components/PropertyCard';

export default function DashboardView({
  user,
  wishlist = [],
  properties = [],
  onNavigate,
  onViewProperty,
  onContact,
  onToggleWishlist,
  onUpdateProfile,
  onLogout,
  activeTab = 'saved',
  setActiveTab,
}) {
  const [profileName, setProfileName] = useState(user?.isLoggedIn ? user.name : '');
  const [profileEmail, setProfileEmail] = useState(user?.isLoggedIn ? user.email : '');
  const [profilePhone, setProfilePhone] = useState(user?.isLoggedIn ? user.phone : '');
  const [profileCity, setProfileCity] = useState(user?.city || 'Chennai');
  const [preferredAssetType, setPreferredAssetType] = useState(user?.preferredAssetType || 'Residential');
  const [preferredBudget, setPreferredBudget] = useState(user?.preferredBudget || '₹25L – ₹75L');

  useEffect(() => {
    setProfileName(user?.isLoggedIn ? user.name || '' : '');
    setProfileEmail(user?.isLoggedIn ? user.email || '' : '');
    setProfilePhone(user?.isLoggedIn ? user.phone || '' : '');
    setProfileCity(user?.city || 'Chennai');
    setPreferredAssetType(user?.preferredAssetType || 'Residential');
    setPreferredBudget(user?.preferredBudget || '₹25L – ₹75L');
  }, [user]);

  const savedProperties = (properties || []).filter((p) => (wishlist || []).includes(p.id));
  const currentTab = ['overview', 'saved', 'profile', 'support'].includes(activeTab) ? activeTab : 'saved';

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
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="font-serif text-3xl font-medium text-foreground">
            Buyer Watchlist &amp; Portal
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {user?.isLoggedIn
              ? `Signed in as ${user.name}`
              : 'Guest watchlist active · Sign in to sync across devices'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {user?.isLoggedIn && (
            <Button variant="outline" size="sm" onClick={onLogout}>
              <LogOut className="size-3.5" />
              Logout
            </Button>
          )}
        </div>
      </div>

      <Tabs value={currentTab} onValueChange={(v) => setActiveTab?.(v)} className="space-y-6">
        <TabsList>
          <TabsTrigger value="saved">Saved Properties ({savedProperties.length})</TabsTrigger>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="support">Advisory Desk</TabsTrigger>
        </TabsList>

        <TabsContent value="saved" className="space-y-4">
          {savedProperties.length > 0 ? (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {savedProperties.map((p) => (
                <PropertyCard
                  key={p.id}
                  property={p}
                  onView={onViewProperty}
                  onContact={onContact}
                  isWishlisted={true}
                  onToggleWishlist={onToggleWishlist}
                />
              ))}
            </div>
          ) : (
            <Card className="p-10 text-center space-y-3">
              <Heart className="mx-auto size-7 text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">No saved properties yet</p>
              <p className="text-xs text-muted-foreground">
                Save any verified auction listing to monitor reserve prices and auction dates here.
              </p>
              <Button size="sm" onClick={() => onNavigate('auctions')}>
                Browse Verified Listings
              </Button>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="overview" className="space-y-4">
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
        </TabsContent>

        <TabsContent value="profile">
          <Card className="max-w-2xl">
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <CardTitle className="font-serif text-lg font-medium flex items-center gap-2">
                <User className="size-4" />
                Bidder Profile &amp; Preferences
              </CardTitle>
              <Badge variant="outline" className="gap-1 text-verified border-verified-border bg-verified-soft">
                <ShieldCheck className="size-3.5" />
                SARFAESI Bidder
              </Badge>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleProfileSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                    <Label htmlFor="prof-email">Email</Label>
                    <Input
                      id="prof-email"
                      type="email"
                      value={profileEmail}
                      onChange={(e) => setProfileEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="prof-phone">Phone</Label>
                    <Input
                      id="prof-phone"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      placeholder="+91 98400 00000"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prof-city">Preferred City / District</Label>
                    <Input
                      id="prof-city"
                      value={profileCity}
                      onChange={(e) => setProfileCity(e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1 border-t border-border">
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
                    Watchlist items: <span className="font-semibold text-foreground">{savedProperties.length}</span>
                  </p>
                  <Button type="submit">Save Profile</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="support">
          <Card className="max-w-lg">
            <CardHeader>
              <CardTitle className="font-serif text-lg font-medium">SKANDX Advisory Desk</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>
                Speak with our legal and inspection desk for assistance on any published SARFAESI or
                DRT auction notice.
              </p>
              <Button asChild>
                <a href="tel:18002027526" className="tabular-nums">
                  <PhoneCall className="size-4" />
                  Call 1800 - 202 - SKANDX
                </a>
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
