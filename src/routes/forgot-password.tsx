import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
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

export const Route = createFileRoute("/forgot-password")({
  ssr: false,
  beforeLoad: () => redirectIfAuthenticated(),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const { data: settings } = useQuery({
    queryKey: qk.settings.auth,
    queryFn: () => getPublicAuthSettings(),
    staleTime: 60_000,
  });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setSent(true);
  }

  if (settings?.allow_password_reset === false) {
    return (
      <AuthLayout
        title="Password reset disabled"
        subtitle="Contact your club administrator for help."
      >
        <div className="flex flex-col gap-3 text-sm text-muted-foreground">
          <p>Password reset is currently disabled by your club.</p>
          <Button asChild variant="outline">
            <Link to="/auth">
              <ArrowLeft className="mr-2 h-4 w-4" /> Back to sign in
            </Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We'll email you a secure link to set a new password."
    >
      {sent ? (
        <div className="flex flex-col gap-4 text-center">
          <p className="text-sm text-muted-foreground">
            Check <span className="font-medium text-foreground">{email}</span> for a reset link. It
            may take a couple of minutes.
          </p>
          <Button asChild variant="outline">
            <Link to="/auth">
              <ArrowLeft className="mr-2 h-4 w-4" /> Back to sign in
            </Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="coach@club.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <Button type="submit" disabled={loading} className="mt-2 w-full">
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Send reset link
          </Button>
          <Link
            to="/auth"
            className="mt-1 text-center text-xs text-muted-foreground hover:text-foreground"
          >
            Back to sign in
          </Link>
        </form>
      )}
    </AuthLayout>
  );
}
