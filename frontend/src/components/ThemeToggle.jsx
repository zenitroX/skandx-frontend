import React from 'react';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/hooks/useTheme';

/** Icon button that switches between the light and dark theme. */
export default function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={`text-muted-foreground hover:text-foreground ${className}`}
    >
      <span className="material-icons-outlined size-4" aria-hidden="true">
        {isDark ? 'light_mode' : 'dark_mode'}
      </span>
    </Button>
  );
}
