import { createServerFn } from "@tanstack/react-start";

export type PublicBranding = {
  name: string;
  tagline: string;
  slogan: string;
  theme: "pitch" | "midnight" | "sunset" | "ocean";
  logoUrl: string | null;
};

export type PublicAuthSettings = {
  allow_signup: boolean;
  allow_password_reset: boolean;
  min_password_length: number;
  maintenance_mode: boolean;
  sign_in_message: string | null;
  require_admin_approval: boolean;
};

const VALID_THEMES = ["pitch", "midnight", "sunset", "ocean"] as const;

/** Public: fetch club branding for use on unauthenticated pages (login, sign-up). */
export const getPublicBranding = createServerFn({ method: "GET" }).handler(
  async (): Promise<PublicBranding> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (supabaseAdmin as any).rpc("get_public_branding");
    const raw = (data ?? {}) as Record<string, unknown>;

    const asString = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
    const name = asString(raw.name) ?? "Club";
    const tagline = asString(raw.tagline) ?? "";
    const slogan = typeof raw.slogan === "string" ? raw.slogan.trim() : "TORE BOBE";
    const themeRaw = asString(raw.theme) as (typeof VALID_THEMES)[number] | undefined;
    const theme = themeRaw && VALID_THEMES.includes(themeRaw) ? themeRaw : "pitch";

    let logoUrl: string | null = null;
    const rawLogo = asString(raw.logo_url);
    if (rawLogo) {
      if (/^https?:\/\//i.test(rawLogo)) {
        logoUrl = rawLogo;
      } else {
        const { data: signed } = await supabaseAdmin.storage
          .from("club-assets")
          .createSignedUrl(rawLogo, 60 * 60 * 24);
        logoUrl = signed?.signedUrl ?? null;
      }
    }

    return { name, tagline, slogan, theme, logoUrl };
  },
);

/** Public: fetch auth settings (needed by /auth, /sign-up, /forgot-password). */
export const getPublicAuthSettings = createServerFn({ method: "GET" }).handler(
  async (): Promise<PublicAuthSettings> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (supabaseAdmin as any)
      .from("auth_settings")
      .select(
        "allow_signup,allow_password_reset,min_password_length,maintenance_mode,sign_in_message,require_admin_approval",
      )
      .eq("id", true)
      .maybeSingle();
    return {
      allow_signup: data?.allow_signup ?? true,
      allow_password_reset: data?.allow_password_reset ?? true,
      min_password_length: data?.min_password_length ?? 8,
      maintenance_mode: data?.maintenance_mode ?? false,
      sign_in_message: data?.sign_in_message ?? null,
      require_admin_approval: data?.require_admin_approval ?? false,
    };
  },
);

/** Admin: update auth settings. Requires settings.manage permission (RLS enforced). */
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const updateAuthSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: Partial<PublicAuthSettings>) => input)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const patch: Record<string, unknown> = { updated_by: userId };
    if (typeof data.allow_signup === "boolean") patch.allow_signup = data.allow_signup;
    if (typeof data.allow_password_reset === "boolean")
      patch.allow_password_reset = data.allow_password_reset;
    if (typeof data.min_password_length === "number")
      patch.min_password_length = data.min_password_length;
    if (typeof data.maintenance_mode === "boolean") patch.maintenance_mode = data.maintenance_mode;
    if ("sign_in_message" in data) patch.sign_in_message = data.sign_in_message ?? null;
    if (typeof data.require_admin_approval === "boolean")
      patch.require_admin_approval = data.require_admin_approval;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (supabase as any).from("auth_settings").update(patch).eq("id", true);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
