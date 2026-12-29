export const HOME_CONTENT = {
  hero: {
    eyebrow: 'SARFAESI Act, 2002 & DRT Bank Auctions',
    headline: 'Institutional discovery for Indian bank-auction assets.',
    subtitle:
      'Search bank auction properties by state or district, asset category, and reserve budget before bidding on the bank’s own auction portal.',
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
      title: 'Reviewed before publication',
      desc: 'Our team reviews each notice before it is published. Always check the bank’s original notice before you bid.',
    },
    {
      iconKey: 'scale',
      title: 'Legal title and encumbrance review',
      desc: 'Structured 8-point diligence covering possession status, survey numbers, municipal dues, and title chain.',
    },
    {
      iconKey: 'landmark',
      title: 'Guided EMD and financing support',
      desc: 'Dedicated advisory on Earnest Money Deposits, site inspections, and official bidding on {portals}.',
    },
  ],
  exploreByCity: {
    heading: 'Explore by City',
    viewAllCta: 'View all cities',
    emptyMessage: 'No listings are currently available to group by city.',
  },
  featuredInventory: {
    heading: 'Current Auctions',
    subtitle: 'Current auctions taken from public bank notices.',
    viewAllPrefix: 'View all',
    viewAllSuffix: 'listings',
    emptyMessage: 'No auction listings are currently available.',
  },
};
