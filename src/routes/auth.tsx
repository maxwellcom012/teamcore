import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Loader2, AlertTriangle } from "lucide-react";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";

import { AuthLayout } from "@/components/auth/auth-layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { getPublicAuthSettings } from "@/lib/public-branding.functions";
import { qk } from "@/lib/query-keys";

const schema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

import { redirectIfAuthenticated } from "@/lib/redirect-if-authenticated";

export const Route = createFileRoute("/auth")({
  ssr: false,
  beforeLoad: () => redirectIfAuthenticated(),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { data: settings } = useQuery({
    queryKey: qk.settings.auth,
    queryFn: () => getPublicAuthSettings(),
    staleTime: 60_000,
  });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (settings?.maintenance_mode) {
      toast.error("Sign-in is temporarily disabled for maintenance.");
      return;
    }
    const parsed = schema.safeParse({ email, password });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (errs[i.path[0] as string] = i.message));
      setErrors(errs);
      return;
    }
    setErrors({});
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    await supabase.rpc("record_login", { _user_id: (await supabase.auth.getUser()).data.user!.id }).then(() => {}, () => {});
    navigate({ to: "/dashboard" });
  }

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Manage your squad, sessions and performance in one place."
    >
      {settings?.sign_in_message && (
        <div className="mb-4 rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
          {settings.sign_in_message}
        </div>
      )}
      {settings?.maintenance_mode && (
        <div className="mb-4 flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Sign-in is temporarily disabled for maintenance. Please try again later.</span>
        </div>
      )}
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="coach@club.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!errors.email}
          />
          {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            {settings?.allow_password_reset !== false && (
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-primary hover:underline"
              >
                Forgot?
              </Link>
            )}
          </div>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!errors.password}
          />
          {errors.password && <p className="text-xs text-destructive">{errors.password}</p>}
        </div>
        <Button
          type="submit"
          disabled={loading || settings?.maintenance_mode}
          className="mt-2 w-full"
        >
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Sign in
        </Button>
        {settings?.allow_signup !== false && (
          <p className="text-center text-xs text-muted-foreground">
            New here?{" "}
            <Link to="/sign-up" className="font-medium text-primary hover:underline">
              Create an account
            </Link>
          </p>
        )}
      </form>
    </AuthLayout>
  );
}
