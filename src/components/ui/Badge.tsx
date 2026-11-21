import React from "react";
import { cn } from "@/lib/utils";

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "default" | "success" | "warning" | "danger" | "info" | "outline";
}

export function Badge({
  className,
  variant = "default",
  children,
  ...props
}: BadgeProps) {
  const variantStyles = {
    default:
      "bg-neutral-100 text-neutral-800 dark:bg-[#181818] dark:text-neutral-300",
    success:
      "bg-neutral-100 text-neutral-900 dark:bg-[#181818] dark:text-neutral-200",
    warning:
      "bg-neutral-200 text-neutral-900 dark:bg-[#202020] dark:text-neutral-200",
    danger:
      "bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400",
    info:
      "bg-neutral-100 text-neutral-800 dark:bg-[#1c1c1c] dark:text-neutral-200",
    outline:
      "bg-transparent text-neutral-600 dark:text-neutral-400",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-none text-xs font-medium tracking-tight select-none border-0",
        variantStyles[variant],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
