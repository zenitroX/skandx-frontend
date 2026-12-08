export const HOME_CONTENT = {
  hero: {
    eyebrow: 'SARFAESI Act, 2002 & DRT Bank Auctions',
    headline: 'Institutional discovery for verified Indian bank-auction assets.',
    subtitle:
      'Search back-office verified bank properties by state or district, asset category, and reserve budget before bidding on official empanelled portals.',
    search: {
      locationPlaceholder: 'Choose state or district',
      locationSearchPlaceholder: 'Search state or district...',
      locationEmpty: 'No matching location in active listings.',
      allLocations: 'All states and districts',
      propertyTypePlaceholder: 'Property Type',
      allPropertyTypes: 'All Property Types',
      budgetPlaceholder: 'Budget Range',
      anyBudget: 'Any Budget',
      exploreCta: 'Explore',
    },
  },
  stats: [
    { key: 'assets_listed', label: 'Assets Listed', currency: false },
    { key: 'auctions_tracked', label: 'Auctions Tracked', currency: false },
    { key: 'auctioned_asset_value', label: 'Auctioned Asset Value', currency: true },
    { key: 'registered_buyers', label: 'Registered Buyers', currency: false },
  ],
  trustPoints: [
    {
      iconKey: 'shield',
      title: 'Only back-office verified listings',
      desc: 'Every SARFAESI and DRT notice is manually checked against the issuing bank’s notice before publication.',
    },
    {
      iconKey: 'scale',
      title: 'Legal title and encumbrance review',
      desc: 'Structured 8-point diligence covering possession status, survey numbers, municipal dues, and title chain.',
    },
    {
      iconKey: 'landmark',
      title: 'Guided EMD and financing support',
      desc: 'Dedicated advisory on Earnest Money Deposits, site inspections, and official e-Bikray / IBAPI / MSTC bidding.',
    },
  ],
  exploreByCity: {
    heading: 'Explore by City',
    viewAllCta: 'View all cities',
    emptyMessage: 'No verified listings are currently available to group by city.',
  },
  featuredInventory: {
    heading: 'Verified Auction Inventory',
    subtitle: 'Current bank-authorized notices cleared by the SKANDX verification desk.',
    viewAllPrefix: 'View all',
    viewAllSuffix: 'listings',
    emptyMessage: 'No verified auction listings are currently available.',
  },
};
