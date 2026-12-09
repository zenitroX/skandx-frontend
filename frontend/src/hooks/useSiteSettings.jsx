import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import { DEFAULT_SITE_SETTINGS, fillSettingsTokens, mergeSiteSettings } from '@/lib/siteSettings';

const SiteSettingsContext = createContext(DEFAULT_SITE_SETTINGS);

/** Loads the Supabase `site_settings` table once and shares it with the app. */
export function SiteSettingsProvider({ children }) {
  const [settings, setSettings] = useState(DEFAULT_SITE_SETTINGS);

  useEffect(() => {
    if (!supabase) return undefined;
    let cancelled = false;
    supabase
      .from('site_settings')
      .select('key,value')
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          // Table not created yet (migration 015 not applied) or Supabase unreachable: keep defaults.
          if (import.meta.env.DEV) console.warn('[site_settings] using built-in defaults:', error.message);
          return;
        }
        setSettings(mergeSiteSettings(data));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return <SiteSettingsContext.Provider value={settings}>{children}</SiteSettingsContext.Provider>;
}

export function useSiteSettings() {
  return useContext(SiteSettingsContext);
}

/** Returns fill(text): replaces {hotline}, {email}, {address}, {portals}, {fee} in page copy. */
export function useFillSettingsTokens() {
  const settings = useSiteSettings();
  return (text) => fillSettingsTokens(text, settings);
}
