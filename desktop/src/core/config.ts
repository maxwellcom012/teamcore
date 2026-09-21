import { z } from "zod";

/**
 * Environment / configuration handling for the desktop app.
 * Values come from Vite env files (.env.development / .env.production).
 */
const envSchema = z.object({
  supabaseUrl: z.string().url().or(z.literal("")),
  supabasePublishableKey: z.string().or(z.literal("")),
  webOrigin: z.string().url().or(z.literal("")),
  segmentationServiceUrl: z.string().url().or(z.literal("")),
  logLevel: z.enum(["debug", "info", "warn", "error"]).default("info"),
  mode: z.enum(["development", "production", "test"]),
});

export type DesktopConfig = z.infer<typeof envSchema> & {
  readonly cloudEnabled: boolean;
  readonly segmentationConfigured: boolean;
};

type RawEnv = Record<string, string | boolean | undefined>;

export function buildConfig(raw: RawEnv): DesktopConfig {
  const mode =
    raw["MODE"] === "production"
      ? "production"
      : raw["MODE"] === "test"
        ? "test"
        : "development";

  const parsed = envSchema.parse({
    supabaseUrl: (raw["VITE_TEAMCORE_SUPABASE_URL"] as string) ?? "",
    supabasePublishableKey:
      (raw["VITE_TEAMCORE_SUPABASE_PUBLISHABLE_KEY"] as string) ?? "",
    webOrigin: (raw["VITE_TEAMCORE_WEB_ORIGIN"] as string) ?? "",
    segmentationServiceUrl: (raw["VITE_SEGMENTATION_SERVICE_URL"] as string) ?? "",
    logLevel: (raw["VITE_LOG_LEVEL"] as string) ?? "info",
    mode,
  });

  return {
    ...parsed,
    cloudEnabled: parsed.supabaseUrl !== "" && parsed.supabasePublishableKey !== "",
    segmentationConfigured: parsed.segmentationServiceUrl !== "",
  };
}

let cached: DesktopConfig | null = null;

/** Lazily reads the bundled env; safe to call from render code. */
export function getConfig(): DesktopConfig {
  if (!cached) {
    cached = buildConfig(import.meta.env as unknown as RawEnv);
  }
  return cached;
}

/** Test helper: replace the active configuration. */
export function setConfigForTests(config: DesktopConfig | null): void {
  cached = config;
}
