import { describe, expect, it } from "vitest";
import { buildConfig } from "../core/config";

describe("desktop configuration", () => {
  it("treats an empty backend configuration as cloud disabled", () => {
    const config = buildConfig({ MODE: "development" });
    expect(config.cloudEnabled).toBe(false);
    expect(config.segmentationConfigured).toBe(false);
    expect(config.logLevel).toBe("info");
    expect(config.mode).toBe("development");
  });

  it("enables cloud features once url and key are present", () => {
    const config = buildConfig({
      MODE: "production",
      VITE_TEAMCORE_SUPABASE_URL: "https://example.supabase.co",
      VITE_TEAMCORE_SUPABASE_PUBLISHABLE_KEY: "key",
      VITE_SEGMENTATION_SERVICE_URL: "http://localhost:9000",
      VITE_LOG_LEVEL: "debug",
    });
    expect(config.cloudEnabled).toBe(true);
    expect(config.segmentationConfigured).toBe(true);
    expect(config.logLevel).toBe("debug");
    expect(config.mode).toBe("production");
  });
});
