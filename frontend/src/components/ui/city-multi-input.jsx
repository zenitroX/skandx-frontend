import * as React from 'react';
import { cn } from '@/lib/utils';
import { MAX_PREFERRED_CITIES, normalizeCity, parseCities } from '@/lib/cities';

/**
 * Chip-style multi-city input.
 * - Enter, comma or Tab adds the typed city; Backspace on an empty field removes the last chip.
 * - Pasting "Chennai, Madurai" adds both.
 * - Shows matching suggestions (e.g. districts that have listings) while typing.
 */
function CityMultiInput({
  id,
  value = [],
  onChange,
  suggestions = [],
  max = MAX_PREFERRED_CITIES,
  placeholder = 'Type a city and press Enter',
  className,
}) {
  const [draft, setDraft] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [highlight, setHighlight] = React.useState(0);
  const inputRef = React.useRef(null);
  const listId = `${id || 'city'}-suggestions`;

  const cities = parseCities(value);
  const atLimit = cities.length >= max;
  const selectedKeys = new Set(cities.map((c) => c.toLowerCase()));

  const matches = React.useMemo(() => {
    const needle = draft.trim().toLowerCase();
    if (!needle) return [];
    return parseCities(suggestions)
      .filter((s) => !selectedKeys.has(s.toLowerCase()) && s.toLowerCase().includes(needle))
      .slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, suggestions, value]);

  const addCities = (raw) => {
    const incoming = parseCities(raw).filter((c) => !selectedKeys.has(c.toLowerCase()));
    if (incoming.length === 0) {
      setDraft('');
      return;
    }
    onChange?.(parseCities([...cities, ...incoming]).slice(0, max));
    setDraft('');
    setHighlight(0);
  };

  const removeCity = (city) => {
    onChange?.(cities.filter((c) => c !== city));
    inputRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown' && matches.length) {
      e.preventDefault();
      setOpen(true);
      setHighlight((h) => (h + 1) % matches.length);
    } else if (e.key === 'ArrowUp' && matches.length) {
      e.preventDefault();
      setHighlight((h) => (h - 1 + matches.length) % matches.length);
    } else if (e.key === 'Enter' || e.key === ',' || (e.key === 'Tab' && draft.trim())) {
      if (!draft.trim() && e.key === 'Enter') return; // let Enter submit the form when empty
      e.preventDefault();
      addCities(open && matches[highlight] ? matches[highlight] : draft);
    } else if (e.key === 'Backspace' && !draft && cities.length) {
      onChange?.(cities.slice(0, -1));
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const handlePaste = (e) => {
    const text = e.clipboardData.getData('text');
    if (text.includes(',')) {
      e.preventDefault();
      addCities(text);
    }
  };

  const showList = open && matches.length > 0 && !atLimit;

  return (
    <div className={cn('relative', className)}>
      <div
        onClick={() => inputRef.current?.focus()}
        className="flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-md bg-secondary/75 px-2 py-1.5 shadow-xs transition-[box-shadow,background-color] duration-150 hover:bg-secondary/95 focus-within:ring-[3px] focus-within:ring-ring/20 dark:bg-secondary/80 cursor-text"
      >
        {cities.map((city) => (
          <span
            key={city}
            className="inline-flex items-center gap-1 rounded-full bg-card py-0.5 pl-2.5 pr-1 text-xs font-medium text-foreground shadow-xs"
          >
            <span className="material-icons-outlined size-3 text-brand-navy" aria-hidden="true">room</span>
            {city}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                removeCity(city);
              }}
              aria-label={`Remove ${city}`}
              className="flex size-4 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive-soft hover:text-destructive cursor-pointer"
            >
              <span className="material-icons-outlined size-3" aria-hidden="true">close</span>
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          id={id}
          type="text"
          value={draft}
          disabled={atLimit}
          onChange={(e) => {
            setDraft(e.target.value);
            setOpen(true);
            setHighlight(0);
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            // Commit whatever was typed so it isn't lost when the user clicks Save.
            setTimeout(() => setOpen(false), 120);
            if (draft.trim()) addCities(draft);
          }}
          placeholder={atLimit ? `Up to ${max} cities` : cities.length ? 'Add another city' : placeholder}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          className="h-6 min-w-[8rem] flex-1 bg-transparent px-1 text-base text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed md:text-sm"
        />
      </div>

      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 w-full overflow-hidden rounded-md bg-popover py-1 text-sm text-popover-foreground shadow-card"
        >
          {matches.map((m, i) => (
            <li
              key={m}
              role="option"
              aria-selected={i === highlight}
              onMouseDown={(e) => {
                e.preventDefault();
                addCities(m);
              }}
              onMouseEnter={() => setHighlight(i)}
              className={cn(
                'flex cursor-pointer items-center gap-2 px-3 py-1.5',
                i === highlight ? 'bg-surface-hover' : ''
              )}
            >
              <span className="material-icons-outlined size-3.5 text-muted-foreground" aria-hidden="true">room</span>
              {m}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export { CityMultiInput, normalizeCity };
