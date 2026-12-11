import React from 'react';
import { buttonVariants } from '@/components/ui/button';
import { Spin } from '@/components/ui/spin';
import { cn } from '@/lib/utils';
import { useTheme } from '@/hooks/useTheme';

/** Animated sun/moon button that switches between the light and dark theme. */
export default function ThemeToggle({ className = '' }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <Spin
      toggled={isDark}
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={cn(
        buttonVariants({ variant: 'ghost', size: 'icon-sm' }),
        '[&_svg]:!size-[19px] text-muted-foreground hover:text-foreground',
        className
      )}
    />
  );
}
