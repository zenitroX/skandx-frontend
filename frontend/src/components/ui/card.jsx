import * as React from "react"
import { cva } from "class-variance-authority"
import { cn } from "@/lib/utils"

const cardVariants = cva(
  "flex flex-col gap-6 rounded-xl border border-border py-6 text-card-foreground",
  {
    variants: {
      variant: {
        default: "bg-card shadow-[var(--shadow-card)]",
        interactive:
          "bg-card shadow-[var(--shadow-card)] transition-[border-color,box-shadow,background-color] duration-150 hover:border-border-strong hover:shadow-[var(--shadow-card-hover)]",
        subtle: "bg-card-subtle",
        beige:
          "border-brand-beige-border bg-brand-beige text-brand-beige-foreground",
        pastelBlue:
          "border-card-pastel-blue-border bg-card-pastel-blue text-card-pastel-blue-foreground shadow-[var(--shadow-card)] [&_[data-slot=card-title]]:text-card-pastel-blue-foreground [&_[data-slot=card-description]]:text-card-pastel-blue-muted",
        flat: "bg-card",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Card({
  className,
  variant = "default",
  ...props
}) {
  return (
    <div
      data-slot="card"
      data-variant={variant}
      className={cn(cardVariants({ variant }), className)}
      {...props} />
  );
}

function CardHeader({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "@container/card-header grid auto-rows-min grid-rows-[auto_auto] items-start gap-2 px-6 has-data-[slot=card-action]:grid-cols-[1fr_auto] [.border-b]:pb-6",
        className
      )}
      {...props} />
  );
}

function CardTitle({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-title"
      className={cn("leading-snug font-semibold tracking-tight text-foreground", className)}
      {...props} />
  );
}

function CardDescription({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-sm leading-relaxed text-muted-foreground", className)}
      {...props} />
  );
}

function CardAction({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        className
      )}
      {...props} />
  );
}

function CardContent({
  className,
  ...props
}) {
  return (<div data-slot="card-content" className={cn("px-6", className)} {...props} />);
}

function CardFooter({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex items-center px-6 [.border-t]:pt-6", className)}
      {...props} />
  );
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
  cardVariants,
}
