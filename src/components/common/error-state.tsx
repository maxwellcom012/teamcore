import { AlertTriangle } from "lucide-react";
import { useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

interface ErrorStateProps {
  title?: string;
  message?: string;
  reset?: () => void;
}

export function ErrorState({
  title = "Something went wrong",
  message,
  reset,
}: ErrorStateProps) {
  const router = useRouter();
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-destructive/40 bg-destructive/5 p-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10">
        <AlertTriangle className="h-6 w-6 text-destructive" />
      </div>
      <div>
        <h3 className="font-display text-base font-semibold">{title}</h3>
        {message && (
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">{message}</p>
        )}
      </div>
      <Button
        onClick={() => {
          router.invalidate();
          reset?.();
        }}
        size="sm"
      >
        Try again
      </Button>
    </div>
  );
}
