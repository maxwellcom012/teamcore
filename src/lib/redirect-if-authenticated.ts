import { redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

/**
 * Use in `beforeLoad` of public auth pages (/auth, /sign-up, /forgot-password)
 * to bounce already-signed-in users to /dashboard.
 *
 * NOTE: Do NOT use on /reset-password — Supabase creates a temporary recovery
 * session when the user opens the reset link, and redirecting would break the
 * flow.
 */
export async function redirectIfAuthenticated() {
  const { data } = await supabase.auth.getUser();
  if (data.user) {
    throw redirect({ to: "/dashboard" });
  }
}
