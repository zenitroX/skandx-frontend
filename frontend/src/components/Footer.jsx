import React from 'react';

export default function Footer({ setActivePage }) {
  const navigate = (page) => {
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="border-t border-border bg-card text-foreground">
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2 space-y-3">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="font-serif text-xl font-semibold tracking-tight text-foreground"
            >
              SKANDX
            </button>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
              Institutional discovery, legal scrutiny, and buyer facilitation for Indian bank auction
              properties under the SARFAESI Act, 2002 and Debt Recovery Tribunal (DRT) proceedings.
            </p>
            <p className="max-w-md text-xs leading-relaxed text-muted-foreground border-l-2 border-border pl-3">
              Statutory notice: SKANDX does not conduct or accept live auction bids. All binding
              bids and Earnest Money Deposits (EMD) are submitted exclusively on official
              bank-empanelled portals (e-Bikray, IBAPI, MSTC, C1 India).
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <h4 className="font-semibold text-foreground">Marketplace</h4>
            <ul className="space-y-2 text-muted-foreground">
              <li>
                <button type="button" onClick={() => navigate('auctions')} className="hover:text-foreground">
                  Verified Listings
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('services')} className="hover:text-foreground">
                  Legal &amp; Valuation Services
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('dashboard')} className="hover:text-foreground">
                  Saved Watchlist
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('about')} className="hover:text-foreground">
                  About SKANDX
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-sm">
            <h4 className="font-semibold text-foreground">Advisory Desk</h4>
            <div className="space-y-1.5 text-muted-foreground">
              <p className="tabular-nums font-medium text-foreground">1800 - 202 - SKANDX</p>
              <p>auctions@skandx.in</p>
              <p className="text-xs leading-relaxed">
                7th Floor, Tidel Park, Rajiv Gandhi Salai, Taramani, Chennai – 600113, Tamil Nadu
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>&copy; {new Date().getFullYear()} SKANDX Technologies Pvt. Ltd. All rights reserved.</span>
          <span>Coverage across SBI, Canara Bank, ICICI Bank, Indian Bank &amp; partner PSBs.</span>
        </div>
      </div>
    </footer>
  );
}
