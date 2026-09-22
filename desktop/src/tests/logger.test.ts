import { describe, expect, it } from "vitest";
import { createLogger, MemorySink } from "../core/logger";

describe("logger", () => {
  it("respects the configured level and keeps records for diagnostics", () => {
    const sink = new MemorySink();
    const logger = createLogger({ scope: "studio", level: "warn", sinks: [sink] });
    logger.debug("hidden");
    logger.info("hidden too");
    logger.warn("visible");
    logger.child("video").error("broken");

    const levels = sink.all().map((r) => `${r.level}:${r.scope}`);
    expect(levels).toEqual(["warn:studio", "error:studio/video"]);
  });

  it("never throws when a sink fails", () => {
    const logger = createLogger({
      scope: "studio",
      level: "info",
      sinks: [
        {
          write() {
            throw new Error("sink down");
          },
        },
      ],
    });
    expect(() => logger.info("still fine")).not.toThrow();
  });
});
