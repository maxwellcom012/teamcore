export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogRecord {
  readonly level: LogLevel;
  readonly scope: string;
  readonly message: string;
  readonly at: string;
  readonly detail?: unknown;
}

export interface LogSink {
  write(record: LogRecord): void;
}

const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

export const consoleSink: LogSink = {
  write(record) {
    const line = `[${record.at}] ${record.level.toUpperCase()} ${record.scope}: ${record.message}`;
    if (record.level === "error") console.error(line, record.detail ?? "");
    else if (record.level === "warn") console.warn(line, record.detail ?? "");
    else console.log(line, record.detail ?? "");
  },
};

/** Keeps the most recent records so the UI can show a diagnostics panel. */
export class MemorySink implements LogSink {
  private records: LogRecord[] = [];
  constructor(private readonly limit = 300) {}
  write(record: LogRecord): void {
    this.records.push(record);
    if (this.records.length > this.limit) this.records.shift();
  }
  all(): readonly LogRecord[] {
    return this.records;
  }
  clear(): void {
    this.records = [];
  }
}

export interface Logger {
  debug(message: string, detail?: unknown): void;
  info(message: string, detail?: unknown): void;
  warn(message: string, detail?: unknown): void;
  error(message: string, detail?: unknown): void;
  child(scope: string): Logger;
}

export function createLogger(options: {
  scope: string;
  level: LogLevel;
  sinks: readonly LogSink[];
}): Logger {
  const emit = (level: LogLevel, message: string, detail?: unknown) => {
    if (ORDER[level] < ORDER[options.level]) return;
    const record: LogRecord = {
      level,
      scope: options.scope,
      message,
      at: new Date().toISOString(),
      detail,
    };
    for (const sink of options.sinks) {
      try {
        sink.write(record);
      } catch {
        // A failing sink must never break the app.
      }
    }
  };

  return {
    debug: (m, d) => emit("debug", m, d),
    info: (m, d) => emit("info", m, d),
    warn: (m, d) => emit("warn", m, d),
    error: (m, d) => emit("error", m, d),
    child: (scope) =>
      createLogger({ scope: `${options.scope}/${scope}`, level: options.level, sinks: options.sinks }),
  };
}

export const memorySink = new MemorySink();
