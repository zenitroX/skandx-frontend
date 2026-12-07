import React from 'react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export default function PropertyCardSkeleton({ variant = 'default' }) {
  if (variant === 'home') {
    return (
      <Card
        aria-hidden="true"
        className="flex flex-col gap-0 py-0 overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-card)]"
      >
        <Skeleton className="aspect-[16/10] w-full rounded-none" />
        <div className="px-4 py-3.5 space-y-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <Skeleton className="h-5 w-3/5" />
            <Skeleton className="h-4 w-16 shrink-0" />
          </div>
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden py-0 gap-0">
      <Skeleton className="h-48 w-full rounded-none" />
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-4 w-24 rounded-full" />
          <Skeleton className="h-4 w-20" />
        </div>
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-4/5" />
          <Skeleton className="h-3.5 w-3/5" />
        </div>
        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
          <div className="space-y-1">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-5 w-24" />
          </div>
          <div className="space-y-1">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-20" />
          </div>
        </div>
        <Skeleton className="h-9 w-full rounded-md" />
      </div>
    </Card>
  );
}
