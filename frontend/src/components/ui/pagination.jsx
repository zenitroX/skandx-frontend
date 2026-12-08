import React from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export function Pagination({ className, ...props }) {
  return (
    <nav
      role="navigation"
      aria-label="pagination"
      data-slot="pagination"
      className={cn('mx-auto flex w-full justify-center', className)}
      {...props}
    />
  );
}

export function PaginationContent({ className, ...props }) {
  return (
    <ul
      data-slot="pagination-content"
      className={cn('flex flex-row items-center gap-1', className)}
      {...props}
    />
  );
}

export function PaginationItem({ ...props }) {
  return <li data-slot="pagination-item" {...props} />;
}

export function PaginationLink({
  className,
  isActive = false,
  size = 'icon',
  href = '#',
  onClick,
  children,
  ...props
}) {
  return (
    <Button
      asChild
      variant={isActive ? 'outline' : 'ghost'}
      size={size}
      className={cn(className)}
    >
      <a
        href={href}
        aria-current={isActive ? 'page' : undefined}
        data-active={isActive || undefined}
        data-slot="pagination-link"
        onClick={onClick}
        {...props}
      >
        {children}
      </a>
    </Button>
  );
}

export function PaginationPrevious({
  className,
  text = 'Previous',
  children,
  ...props
}) {
  return (
    <PaginationLink
      aria-label="Go to previous page"
      size="default"
      className={cn('gap-1 px-2.5 sm:pl-2.5', className)}
      {...props}
    >
      {children ?? (
        <>
          <span className="material-icons-outlined size-4" aria-hidden="true">chevron_left</span>
          <span className="hidden sm:block">{text}</span>
        </>
      )}
    </PaginationLink>
  );
}

export function PaginationNext({
  className,
  text = 'Next',
  children,
  ...props
}) {
  return (
    <PaginationLink
      aria-label="Go to next page"
      size="default"
      className={cn('gap-1 px-2.5 sm:pr-2.5', className)}
      {...props}
    >
      {children ?? (
        <>
          <span className="hidden sm:block">{text}</span>
          <span className="material-icons-outlined size-4" aria-hidden="true">chevron_right</span>
        </>
      )}
    </PaginationLink>
  );
}

export function PaginationEllipsis({ className, ...props }) {
  return (
    <span
      aria-hidden="true"
      data-slot="pagination-ellipsis"
      className={cn('flex size-9 items-center justify-center', className)}
      {...props}
    >
      <span className="material-icons-outlined size-4" aria-hidden="true">more_horiz</span>
      <span className="sr-only">More pages</span>
    </span>
  );
}
