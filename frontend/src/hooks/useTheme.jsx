import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'skandx_theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

const ThemeContext = createContext({ theme: 'light', toggleTheme: () => {} });

function getSystemTheme() {
  return window.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light';
}

// The visitor's explicit choice, or null while they have not picked one (follow the OS).
function readStoredTheme() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === 'dark' || value === 'light' ? value : null;
  } catch {
    return null;
  }
}

/**
 * Light/dark theme. Follows the OS setting until the visitor clicks the toggle,
 * then remembers that choice. index.html applies the same rule before first
 * paint, so this provider only has to keep the `dark` class in sync afterwards.
 */
export function ThemeProvider({ children }) {
  const [stored, setStored] = useState(readStoredTheme);
  const [system, setSystem] = useState(getSystemTheme);
  const theme = stored ?? system;

  useEffect(() => {
    const query = window.matchMedia?.(DARK_QUERY);
    if (!query) return undefined;
    const onChange = (event) => setSystem(event.matches ? 'dark' : 'light');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setStored(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage blocked (private mode): the choice still applies for this visit.
    }
  }, [theme]);

  const value = useMemo(() => ({ theme, toggleTheme }), [theme, toggleTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
