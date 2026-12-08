import * as React from "react"
import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform] duration-150 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 active:translate-y-[0.5px] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/35 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_.material-icons-outlined]:pointer-events-none [&_.material-icons-outlined]:shrink-0 [&_.material-icons-outlined:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-xs hover:bg-primary-hover",
        secondary:
          "border-0 bg-secondary text-secondary-foreground shadow-xs hover:bg-secondary-hover",
        dusty:
          "bg-brand-dusty text-brand-dusty-foreground shadow-xs hover:bg-brand-dusty-hover",
        soft:
          "border-0 bg-brand-navy-soft text-brand-navy hover:bg-brand-navy-soft/80",
        outline:
          "border-0 bg-secondary/80 text-foreground shadow-xs hover:bg-secondary dark:bg-secondary/85 dark:hover:bg-secondary-hover",
        ghost:
          "text-foreground hover:bg-secondary hover:text-foreground",
        destructive:
          "bg-destructive-solid text-white shadow-xs hover:bg-destructive-solid-hover focus-visible:ring-destructive/25",
        "destructive-outline":
          "border-0 bg-destructive-soft text-destructive hover:bg-destructive-soft/80 focus-visible:ring-destructive/25",
        amber:
          "border-0 bg-brand-amber-soft text-brand-amber-foreground hover:bg-brand-amber-soft/80",
        gold:
          "border-0 bg-[#f0c811] text-[#0F172A] font-semibold shadow-xs hover:bg-[#dfb90d] active:bg-[#d1ac08]",
        link:
          "text-primary underline-offset-4 hover:underline active:translate-y-0",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg,>.material-icons-outlined]:px-3",
        xs: "h-6 gap-1 rounded-md px-2 text-xs has-[>svg,>.material-icons-outlined]:px-1.5 [&_svg:not([class*='size-'])]:size-3 [&_.material-icons-outlined:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 rounded-md px-3 has-[>svg,>.material-icons-outlined]:px-2.5",
        lg: "h-10 rounded-md px-6 has-[>svg,>.material-icons-outlined]:px-4",
        icon: "size-9",
        "icon-xs": "size-6 rounded-md [&_svg:not([class*='size-'])]:size-3 [&_.material-icons-outlined:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props} />
  );
}

export { Button, buttonVariants }
