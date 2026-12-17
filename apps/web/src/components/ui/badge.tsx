import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "bg-slate-100 text-slate-700",
        primary: "bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/15",
        success:
          "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15",
        warning:
          "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20",
        danger: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/15",
        outline: "border border-slate-200 bg-white text-slate-700",
        navy: "bg-slate-800/90 text-slate-300 border border-slate-700/80",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
