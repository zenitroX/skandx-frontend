import React from 'react';
import { Link } from 'react-router-dom';
import { COMMON_CONTENT } from '../content/common';
import { scrollMainToTop } from '../data/propertiesData';
import HeroSkylineBackdrop from './home/HeroSkylineBackdrop';
import { useFillSettingsTokens } from '@/hooks/useSiteSettings';

export default function Footer({ setActivePage }) {
  const fill = useFillSettingsTokens();
  const { brand, footer } = COMMON_CONTENT;
  const navigate = (page) => {
    setActivePage(page);
    scrollMainToTop();
  };

  return (
    <footer className="relative overflow-hidden bg-card text-foreground">
      <HeroSkylineBackdrop mode="footer" />
      <div className="relative z-10 w-full px-4 py-6 sm:px-6">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2 space-y-3">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="font-serif text-xl font-semibold tracking-tight text-foreground"
            >
              {brand.legalName}
            </button>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
              {footer.description}
            </p>
            <p className="max-w-md text-xs leading-relaxed text-muted-foreground border-l-2 border-border pl-3">
              {fill(footer.statutoryNotice)}
            </p>
          </div>

          <div className="space-y-2.5 text-sm">
            <h4 className="font-semibold text-foreground">{footer.marketplaceHeading}</h4>
            <ul className="space-y-2 text-muted-foreground">
              {footer.marketplaceLinks.map((link) => (
                <li key={link.page}>
                  <button type="button" onClick={() => navigate(link.page)} className="hover:text-foreground">
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2.5 text-sm">
            <h4 className="font-semibold text-foreground">{footer.advisoryHeading}</h4>
            <div className="space-y-1.5 text-muted-foreground">
              <p className="tabular-nums font-medium text-foreground">{fill(footer.advisoryPhone)}</p>
              <p>{fill(footer.advisoryEmail)}</p>
              <p className="text-xs leading-relaxed">{fill(footer.advisoryAddress)}</p>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2 border-t border-border pt-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>
            &copy; {new Date().getFullYear()} {footer.copyrightSuffix} ·{' '}
            <Link to="/privacy" onClick={scrollMainToTop} className="underline hover:text-foreground">
              Privacy policy
            </Link>{' '}
            ·{' '}
            <Link to="/delete-account" onClick={scrollMainToTop} className="underline hover:text-foreground">
              Delete account
            </Link>
          </span>
          <span>{footer.coverageNote}</span>
        </div>
      </div>
    </footer>
  );
}
