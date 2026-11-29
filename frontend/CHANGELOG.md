# Frontend Redesign Changelog

## Summary
Redesigned the SKANDX frontend (`frontend/`) using **Tailwind CSS v4** and **shadcn/ui** (Radix UI primitives + `sonner`) with a restrained "private banking meets modern fintech" visual system.

**No business logic, API client calls (`src/data/api.js`), routing behavior, subdomain isolation (`src/utils/domain.js`), admin auth guards, or backend contracts were changed.**

## Visual & Component Changes
- **Theme & Typography (`index.html`, `src/index.css`):**
  - Loaded `Newsreader` (editorial serif display) and `Inter` (UI sans-serif) with `tabular-nums` for all prices, reserve amounts, and dates.
  - Defined CSS variables for warm off-white background (`#FAFAF9`), deep ink/navy (`#0F172A`), 1px stone borders (`#E7E5E4`), emerald verified (`#047857`), amber pending (`#B45309`), and consistent `rounded-md` (`6px`) radius.
  - Added `prefers-reduced-motion` support and removed decorative shadows/gradients.
- **shadcn/ui Components (`src/components/ui/`):**
  - Installed `button`, `card`, `badge`, `dialog`, `input`, `select`, `tabs`, `table`, `sheet`, `label`, `sonner`, `skeleton`, and `dropdown-menu`.
- **Shared Layout & Modals (`Header.jsx`, `Footer.jsx`, `Toast.jsx`, `ContactModal.jsx`, `AuthModal.jsx`, `ShareModal.jsx`, `SiteVisitModal.jsx`, `SearchOverlay.jsx`):**
  - Header with `SKANDX` serif wordmark, simplified navigation, single primary `Contact Desk` button displaying `1800-202-SKANDX`, and mobile `Sheet` drawer.
  - Footer with statutory SARFAESI / official portal disclaimer and factual company details.
  - `ContactModal` rebuilt on shadcn `Dialog` + `Select` + `Input` with one-tap hotline, WhatsApp chat, inline validation, and 5% service mandate disclosure.
- **Customer Views (`HomeView.jsx`, `PropertiesView.jsx`, `PropertyCard.jsx`, `PropertyDetailsView.jsx`, `CompareView.jsx`, `DashboardView.jsx`, `ServicesView.jsx`, `AboutView.jsx`):**
  - Editorial hero with 3 trust points, no stock hero imagery or gradients.
  - `PropertiesView` with desktop sidebar filters, mobile `Sheet` filter drawer, `Skeleton` loading states, and compact `PropertyCard`s displaying verified status, exact `₹` Indian formatting, auction date, and `Contact` action (never `Bid Now`).
  - `PropertyDetailsView` with two-column layout, key facts `Table`, `"What happens next"` process strip, sticky desktop reserve card, and mobile bottom action bar.
- **Admin Desk (`AdminLoginView.jsx`, `AdminView.jsx`):**
  - Utilitarian dark-slate operations shell with left sidebar navigation (`Verification Queue`, `Published Properties`, `Buyer Leads`, `Crawler`).
  - Verification Queue `Table` with amber `PENDING_REVIEW` badges, inline edit `Sheet`, `[Verify & Publish]` confirmation `Dialog`, and `sonner` toasts.
  - Buyer Leads `Table` with per-row status `Select` and status filter; Crawler tab with monospace log terminal.
