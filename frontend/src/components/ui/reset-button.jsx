import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Button whose reset arrow spins back once each time it is clicked. */
export function ResetButton({ onReset, children = 'Reset', className, ...props }) {
  const [spinning, setSpinning] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const handleClick = () => {
    setSpinning(true);
    onReset?.();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSpinning(false), 500);
  };

  return (
    <Button type="button" onClick={handleClick} className={cn('group', className)} {...props}>
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={cn(
          'size-3.5 shrink-0 motion-safe:ease-[cubic-bezier(0.34,1.56,0.64,1)]',
          spinning ? 'motion-safe:-rotate-[360deg] motion-safe:transition-transform motion-safe:duration-500' : 'rotate-0'
        )}
      >
        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5" />
      </svg>
      {children}
    </Button>
  );
}
