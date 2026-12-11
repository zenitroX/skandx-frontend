# SKANDX UI Style Guide

The visual language of the SKANDX website (`frontend/`), written from the source tokens in `frontend/src/styles/colors.css`, `frontend/src/index.css` and the shared primitives in `frontend/src/components/ui/`. When the code and this document disagree, the code wins; update this file.

## 1. Principles

- **Institutional, calm, borderless.** Trust comes from restraint: navy and neutral surfaces, soft shadows, no outlines.
- **Separation by surface, not by line.** Every `--border*` token is `transparent`. Cards, inputs and panels are told apart by background tone and shadow.
- **Amber is rare.** It marks attention and the logo. Use it sparingly.
- **Numbers are tabular.** Prices, dates and counts use `tabular-nums`.

## 2. Colour

### 2.1 Brand palette (light)

| Token | Hex | Use |
|---|---|---|
| `--brand-navy` / `--primary` | `#165A8C` | Primary actions, links, focus ring |
| `--primary-hover` | `#104770` | Primary hover and pressed |
| `--brand-navy-soft` / `--accent` | `#EBF4FB` | Selected tab, info tint, hover fill |
| `--brand-dusty` | `#547792` | Secondary brand accent, "review" states |
| `--brand-dusty-soft` | `#EEF4F8` | Dusty-blue tint panels |
| `--brand-amber` | `#F0C811` | Attention CTAs (call, contact) and the wordmark accent |
| `--brand-amber-soft` | `#FFF4E2` | Pending tint |
| `--brand-amber-foreground` | `#7C4A03` | Text on amber-soft |
| `--brand-amber-on-solid` | `#1A263B` | Text on solid amber |
| `--brand-beige` | `#E8E2DB` | Warm decorative surfaces |

### 2.2 Surfaces and text (light)

| Token | Hex | Use |
|---|---|---|
| `--background` | `#F7F8FA` | Page canvas |
| `--card` | `#FFFFFF` | Cards, popovers |
| `--card-subtle` | `#F3F5F9` | Sunken panels, form groups |
| `--muted` | `#F1F4F9` | Muted fills, neutral badges |
| `--secondary` | `#EEF2F7` | Secondary buttons |
| `--surface-hover` | `#EEF2F7` | Row and item hover |
| `--foreground` / `--card-foreground` | `#1A263B` | Primary text |
| `--muted-foreground` | `#52627A` | Secondary text (≥4.5:1 on every surface) |
| `--text-secondary` | `#64748B` | Tertiary labels on white only |

### 2.3 Semantic status

| Meaning | Solid / text | Soft background |
|---|---|---|
| Verified / live | `--verified` `#0D6E48` (text `#065F46`) | `--verified-soft` `#ECFDF5` |
| Pending / attention | `--pending` `#8A5103` (text `#7C4A03`) | `--pending-soft` `#FFF4E2` |
| Destructive / error | `--destructive-solid` `#B91C1C` | `--destructive-soft` `#FEF2F2` |
| Info / active | `--info-foreground` `#165A8C` | `--info-soft` `#EBF4FB` |
| Review (dusty) | `--indigo-foreground` `#2F4E68` | `--indigo-soft` `#EEF4F8` |
| Neutral / closed | `--neutral-foreground` `#334155` | `--neutral-soft` `#F1F4F9` |

### 2.4 Dark theme (`.dark`)

The dark theme is a deep navy, not black. Brand colours are lightened so they keep contrast.

- Background `#0B111E`, card `#111A2C`, card-subtle `#152036`, popover `#131E33`.
- Text `#F1F5F9`; muted text `#94A3B8`.
- Primary becomes `#5DB2EE` (hover `#78C1F2`), with `#0B111E` text on it.
- Amber stays `#F0C811` for the CTA; amber text on dark is `#FAB95B`.
- Verified text `#6EE7B7` on `rgba(16,185,129,0.14)`.

Always read a colour from a token, so both themes switch together.

### 2.5 Glass and media

- `--glass-surface` `rgba(255,255,255,0.72)` and `--liquid-glass-*` for floating controls over imagery.
- `--scrim` `rgba(26,38,59,0.52)` behind modals and hero images.
- `--media-surface` `#1A263B` with `--media-text` `#F7F8FA` for overlay text on photos.

## 3. Typography

| Role | Family | Notes |
|---|---|---|
| Display / headings | **Newsreader** (serif) | `font-serif`. Editorial voice for h1–h3 and hero copy |
| Body / UI | **Inter** (sans) | `font-sans`. Default for everything else |
| Data / code | system mono | `font-mono` |

- Base size is `16.5px` on `html`. Body text is `text-sm` (14px) in most panels.
- Headings are `tracking-tight`. Section titles use `font-serif`, usually `text-lg`–`text-xl`.
- Labels and metadata: `text-xs` (12px) in `text-muted-foreground`. Avoid `text-[10px]` and `text-[11px]`. Those sizes were removed from the dashboard and should not return.
- Use `tabular-nums` for prices, counts and dates.
- Keep sentence case for labels. Uppercase is reserved for small table headers, and even there only with letter-spacing.

## 4. Shape, spacing and elevation

- **Radius:** base `--radius: 0.5rem` (8px). `rounded-md` 8px for controls, `rounded-lg` 10px for cards, `rounded-xl` 12px for large panels, `rounded-full` for badges and pills.
- **Borders:** none. `--border-width: 0px`. Separation comes from surface tone or shadow.
- **Shadows:**
  - `--shadow-xs` for buttons and inputs.
  - `--shadow-card` for cards at rest.
  - `--shadow-card-hover` (navy-tinted) for interactive cards on hover.
  - `--shadow-popover` for menus and dialogs.
- **Spacing:** Tailwind's default scale. Cards use `p-4` to `p-6`. Stack related items with `gap-2` to `gap-3`, and separate sections with `gap-5` to `gap-6`.
- **Motion:** 150ms `ease` on colour, shadow and transform. Interactive buttons get `active:translate-y-[0.5px]`.

## 5. Components

### 5.1 Buttons (`components/ui/button.jsx`)

| Variant | Look | When |
|---|---|---|
| `default` | Navy fill, white text | The main action on a screen |
| `secondary` | Light-blue-grey fill | Secondary actions |
| `outline` | Soft grey fill, no outline | Tertiary actions in toolbars |
| `ghost` | No fill, hover tint | Inline and icon-only actions |
| `soft` | Navy-soft fill, navy text | Lighter emphasis |
| `amber` | Amber-soft fill, amber-brown text | Attention, but not urgent |
| `gold` | Solid amber `#F0C811`, dark text | The call and contact CTA |
| `destructive` / `destructive-outline` | Red solid / red-soft | Delete, reject |
| `link` | Text, underline on hover | Inline links |

Sizes: `xs` 24px, `sm` 32px, `default` 36px, `lg` 40px. Icon-only buttons are square at the same heights.

Focus: 3px ring at 25% `--ring`. Disabled: 50% opacity, no pointer events.

### 5.2 Cards (`components/ui/card.jsx`)

- `default`: white, `--shadow-card`, `rounded-xl`, no border, `py-6`.
- `interactive`: adds the navy-tinted hover shadow. Use for clickable tiles.
- `subtle`: `--card-subtle` background, no shadow. Use for grouped form areas.
- `beige` / `pastelBlue`: warm or pale-blue feature cards.
- `glass`: frosted, for floating panels over imagery.

### 5.3 Badges (`components/ui/badge.jsx`)

Pill shape, `text-xs font-medium`, `px-2 py-0.5`. Variants map to status:

- `verified`, `pending`, `info`, `danger`, `neutral`, `dusty`, `beige`.
- `outline` and `secondary` for non-status tags.

### 5.4 Inputs, selects and tabs

- Inputs and selects: `bg-secondary/75`, no border, `rounded-md`, `h-9`, `shadow-xs`, 3px focus ring at 20% `--ring`.
- Navigation tabs (header, dashboard sidebar): the active item uses the navy-soft fill with navy text; inactive items stay muted. A shared `Tabs` primitive exists in `components/ui/tabs.jsx` but pages mostly build their own.

### 5.5 Tables and lists

- White card wrapper with `--shadow-card`, no grid lines.
- Header row: `text-xs font-semibold text-muted-foreground`.
- Row hover: `--surface-hover`.
- Row separators are optional and very faint.

### 5.6 Sidebar (admin)

- Background `--sidebar-bg` (white), items use `--sidebar-item-hover`.
- Active item: `--sidebar-item-active-bg` with `--sidebar-item-active-fg` navy text.

## 6. Layout

- Page canvas `#F7F8FA`. Content is centred with generous side padding.
- Sections are separated by whitespace, not dividers.
- Two-column pages: main content on the left and a fixed-width side rail on the right (the buyer dashboard uses `lg:grid-cols-[minmax(0,1fr)_340px]`), collapsing to one column on mobile.
- Mobile: single column, stacked cards, full-width buttons for primary actions.

## 7. Iconography

- Material Icons Outlined, loaded from Google Fonts.
- Use the `material-icons-outlined` class with a `size-*` class. Default icon size is `size-4` (16px) inside buttons.
- Icons inside a tinted circle or square (`bg-brand-navy-soft` or `bg-brand-dusty-soft`) mark feature headers.

## 8. Voice in UI copy

- Plain, factual, institutional. Say what the notice says, and say "not stated" when the data is missing. Never imply a value that the source did not provide.
- Keep the statutory line visible wherever bidding is mentioned: SKANDX does not conduct auctions or accept bids; bids go through the bank's official portals.

## 9. Known gaps

- The `gold` button hardcodes `#f0c811` and `#0F172A` instead of using `--brand-amber` and `--brand-amber-on-solid`. Move them to tokens.
- `--muted-foreground` and `--text-secondary` are close but not identical. Prefer `--muted-foreground` for body text.
- Some older panels still use `text-[10px]` / `text-[11px]`. Convert them to `text-xs`.

## 10. Where things live

| Concern | File |
|---|---|
| Colour tokens (light and dark) | `frontend/src/styles/colors.css` |
| Theme mapping, radii, fonts, surface utilities | `frontend/src/index.css` |
| Buttons, badges, cards | `frontend/src/components/ui/` |
| Zenscrape panel (sister app, same palette) | `zenscrape/frontend/src/styles.css` |
