import { cn } from "@/lib/utils";

interface CardProps {
  children: React.ReactNode;
  className?: string;
  variant?: "default" | "completed" | "partial" | "missed" | "inset";
  padding?: "default" | "none" | "compact" | "hero";
}

const variantClasses = {
  default: "bg-bg-card border-border",
  completed: "bg-completed-bg border-completed-border",
  partial: "bg-partial-bg border-partial-border",
  missed: "bg-missed-bg border-missed-border",
  inset: "bg-bg-base border-border",
};

const paddingClasses = {
  default: "p-5 sm:p-6",
  none: "p-0",
  compact: "px-3 py-3 sm:px-3.5",
  hero: "px-5 py-6 sm:px-8 sm:py-8",
};

export function Card({
  children,
  className,
  variant = "default",
  padding = "default",
}: CardProps) {
  return (
    <div
      className={cn(
        "rounded-[22px] border shadow-[0_8px_30px_rgba(0,0,0,0.05)]",
        paddingClasses[padding],
        variantClasses[variant],
        className
      )}
    >
      {children}
    </div>
  );
}
