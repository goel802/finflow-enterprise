import * as React from "react";
import { cn } from "@/lib/utils";

interface AvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  initials: string;
  size?: "sm" | "md" | "lg";
}

const SIZE_CLASSES = {
  sm: "h-7 w-7 text-xs",
  md: "h-9 w-9 text-xs",
  lg: "h-10 w-10 text-sm",
} as const;

export function Avatar({
  initials,
  size = "md",
  className,
  ...props
}: AvatarProps) {
  return (
    <div
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-blue-600 font-semibold text-white select-none",
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    >
      {initials}
    </div>
  );
}
