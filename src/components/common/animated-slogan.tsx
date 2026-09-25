import { cn } from "@/lib/utils";

export function AnimatedSlogan({
  children,
  className,
}: {
  children: string | null | undefined;
  className?: string;
}) {
  const slogan = children?.trim();
  if (!slogan) return null;

  return (
    <span
      className={cn(
        "animate-slogan-reveal animate-slogan-shimmer bg-clip-text font-display font-bold uppercase text-transparent",
        className,
      )}
      style={{
        backgroundImage:
          "linear-gradient(90deg, var(--primary), var(--brand-red), var(--primary))",
      }}
    >
      {slogan}
    </span>
  );
}