import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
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

import { redirectIfAuthenticated } from "@/lib/redirect-if-authenticated";

export const Route = createFileRoute("/sign-up")({
  ssr: false,
  beforeLoad: () => redirectIfAuthenticated(),
  component: SignUpPage,
});

function SignUpPage() {
  const navigate = useNavigate();
  const [full_name, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { data: settings, isLoading: settingsLoading } = useQuery({
    queryKey: qk.settings.auth,
    queryFn: () => getPublicAuthSettings(),
    staleTime: 60_000,
  });

  const minLen = settings?.min_password_length ?? 8;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (settings?.allow_signup === false) {
      toast.error("Sign-ups are currently disabled.");
      return;
    }
    const schema = z.object({
      full_name: z.string().trim().min(2, "Enter your full name").max(120),
      email: z.string().trim().email("Enter a valid email").max(255),
      password: z
        .string()
        .min(minLen, `Password must be at least ${minLen} characters`)
        .max(72),
    });
    const parsed = schema.safeParse({ full_name, email, password });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => (errs[i.path[0] as string] = i.message));
      setErrors(errs);
      return;
    }
    setErrors({});
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: window.location.origin,
        data: { full_name: parsed.data.full_name },
      },
    });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    if (settings?.require_admin_approval) {
      // Trigger set profile.status='invited' — sign out and inform.
      await supabase.auth.signOut();
      toast.success("Account created. An administrator must approve it before you can sign in.");
      navigate({ to: "/auth" });
      return;
    }
    toast.success("Account created. Signing you in…");
    navigate({ to: "/dashboard" });
  }

  if (settings?.allow_signup === false) {
    return (
      <AuthLayout title="Sign-ups closed" subtitle="Contact your club administrator for access.">
        <div className="flex flex-col gap-3 text-sm text-muted-foreground">
          <p>New account registration is currently disabled by your club.</p>
          <Button asChild variant="outline">
            <Link to="/auth">Back to sign in</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create your account" subtitle="Start managing your club in minutes.">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="full_name">Full name</Label>
          <Input
            id="full_name"
            autoComplete="name"
            value={full_name}
            onChange={(e) => setFullName(e.target.value)}
            aria-invalid={!!errors.full_name}
          />
          {errors.full_name && <p className="text-xs text-destructive">{errors.full_name}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!errors.email}
          />
          {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!errors.password}
          />
          <p className="text-[11px] text-muted-foreground">
            Minimum {minLen} characters.
          </p>
          {errors.password && <p className="text-xs text-destructive">{errors.password}</p>}
        </div>
        <Button type="submit" disabled={loading || settingsLoading} className="mt-2 w-full">
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Create account
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Already have an account?{" "}
          <Link to="/auth" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
