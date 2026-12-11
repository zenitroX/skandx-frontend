import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { restoreEnglish, startTranslating } from '@/lib/domTranslator';

const STORAGE_KEY = 'skandx_lang';

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'தமிழ்' },
  { code: 'hi', label: 'हिन्दी' },
];

// Dictionaries map the exact English UI text to its translation; loaded on demand.
const LOADERS = {
  ta: () => import('@/locales/ta.js'),
  hi: () => import('@/locales/hi.js'),
};

const LanguageContext = createContext({ language: 'en', setLanguage: () => {}, languages: LANGUAGES });

function readStoredLanguage() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return LANGUAGES.some((l) => l.code === value) ? value : 'en';
  } catch {
    return 'en';
  }
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(readStoredLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
    const root = document.body;
    if (language === 'en') {
      restoreEnglish(root);
      return undefined;
    }
    let stop = null;
    let cancelled = false;
    LOADERS[language]()
      .then((mod) => {
        if (!cancelled) stop = startTranslating(root, mod.default);
      })
      .catch(() => {
        // Dictionary failed to load: the site stays in English.
      });
    return () => {
      cancelled = true;
      stop?.();
      restoreEnglish(root);
    };
  }, [language]);

  const value = useMemo(
    () => ({
      language,
      languages: LANGUAGES,
      setLanguage: (code) => {
        setLanguageState(code);
        try {
          localStorage.setItem(STORAGE_KEY, code);
        } catch {
          // Storage blocked: the choice still applies for this visit.
        }
      },
    }),
    [language]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
