import React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "subtle";
  size?: "xs" | "sm" | "md" | "lg" | "icon";
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      "inline-flex items-center justify-center font-medium transition-colors duration-150 rounded-none border-0 focus:outline-none disabled:opacity-40 disabled:pointer-events-none select-none active:scale-[0.99]";

    const sizeStyles = {
      xs: "text-xs px-2.5 py-1 gap-1.5",
      sm: "text-xs px-3 py-1.5 gap-1.5",
      md: "text-sm px-4 py-2 gap-2",
      lg: "text-base px-6 py-2.5 gap-2.5",
      icon: "p-2 w-9 h-9",
    };

    const variantStyles = {
      primary:
        "bg-black text-white hover:bg-neutral-800 shadow-sm dark:bg-white dark:text-black dark:hover:bg-neutral-200",
      secondary:
        "bg-neutral-100 text-neutral-900 hover:bg-neutral-200 dark:bg-[#141414] dark:text-neutral-100 dark:hover:bg-[#1f1f1f]",
      outline:
        "bg-transparent text-neutral-800 hover:bg-neutral-100 dark:text-neutral-200 dark:hover:bg-neutral-900",
      ghost:
        "bg-transparent hover:bg-neutral-100 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white dark:hover:bg-neutral-900",
      danger:
        "bg-neutral-900 text-red-400 hover:bg-neutral-800 dark:bg-neutral-900 dark:text-red-400 dark:hover:bg-neutral-800",
      subtle:
        "bg-neutral-100 text-neutral-800 hover:bg-neutral-200 dark:bg-[#171717] dark:text-neutral-200 dark:hover:bg-[#222222]",
    };

    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(baseStyles, sizeStyles[size], variantStyles[variant], className)}
        {...props}
      >
        {loading ? (
          <span className="inline-block w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
        ) : null}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";
