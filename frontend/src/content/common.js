export const COMMON_CONTENT = {
  brand: {
    name: 'Skandaxis',
    legalName: 'Skandaxis',
    adminTitle: 'Admin Desk',
    advisoryTitle: 'Skandaxis Auction Advisory',
    advisoryBank: 'Skandaxis Desk',
    advisoryLocation: 'India',
  },
  nav: {
    customerLinks: [
      { id: 'home', label: 'Home' },
      { id: 'auctions', label: 'Listings' },
      { id: 'services', label: 'Services' },
      { id: 'about', label: 'About' },
    ],
    adminLinks: [
      { id: 'verification', label: 'Verification Queue' },
      { id: 'published', label: 'Published Properties' },
      { id: 'leads', label: 'Buyer Leads' },
      { id: 'scrapers', label: 'Crawler' },
    ],
    modeSwitcher: {
      buyer: 'Buyer',
      admin: 'Admin',
    },
    account: {
      signIn: 'Sign in',
      savedWatchlist: 'Saved & Watchlist',
      accountSettings: 'Account Settings',
      signOut: 'Exit Admin',
    },
    languages: ['English', 'தமிழ்', 'हिन्दी'],
  },
  floating: {
    connectingBackend: 'Connecting to backend…',
    contactLabel: 'Contact',
    contactAriaLabel: 'Contact Skandaxis Advisory',
  },
  footer: {
    description:
      'Institutional discovery, legal scrutiny, and buyer facilitation for Indian bank auction properties under the SARFAESI Act, 2002 and Debt Recovery Tribunal (DRT) proceedings.',
    statutoryNotice:
      'Statutory notice: Skandaxis does not conduct or accept live auction bids. All binding bids and Earnest Money Deposits (EMD) are submitted exclusively on official bank-empanelled portals ({portals}).',
    marketplaceHeading: 'Marketplace',
    marketplaceLinks: [
      { page: 'auctions', label: 'Verified Listings' },
      { page: 'services', label: 'Legal & Valuation Services' },
      { page: 'dashboard', label: 'Saved Watchlist' },
      { page: 'about', label: 'About Skandaxis' },
    ],
    advisoryHeading: 'Advisory Desk',
    advisoryPhone: '{hotline}',
    advisoryEmail: '{email}',
    advisoryAddress: '{address}',
    copyrightSuffix: 'SKANDX Technologies Pvt. Ltd. All rights reserved.',
    coverageNote: 'Coverage across SBI, Canara Bank, ICICI Bank, Indian Bank & partner PSBs.',
  },
};
