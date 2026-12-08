import * as React from "react"
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/35 [&>svg]:pointer-events-none [&>svg]:size-3 [&>.material-icons-outlined]:pointer-events-none [&>.material-icons-outlined:not([class*='size-'])]:size-3",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground [a&]:hover:bg-primary-hover",
        secondary:
          "border-border bg-secondary text-secondary-foreground [a&]:hover:bg-secondary-hover",
        outline:
          "border-border bg-card text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        ghost:
          "text-foreground [a&]:hover:bg-accent [a&]:hover:text-accent-foreground",
        link:
          "text-primary underline-offset-4 [a&]:hover:underline",
        destructive:
          "bg-destructive-solid text-white focus-visible:ring-destructive/25 [a&]:hover:bg-destructive-solid-hover",
        verified:
          "border-verified-border bg-verified-soft text-verified-foreground",
        pending:
          "border-pending-border bg-pending-soft text-pending-foreground",
        info:
          "border-info-border bg-info-soft text-info-foreground",
        dusty:
          "border-brand-dusty-border bg-brand-dusty-soft text-indigo-foreground",
        neutral:
          "border-neutral-border bg-neutral-soft text-neutral-foreground",
        danger:
          "border-destructive-border bg-destructive-soft text-destructive-soft-foreground",
        beige:
          "border-brand-beige-border bg-brand-beige text-brand-beige-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props} />
  );
}

export { Badge, badgeVariants }
