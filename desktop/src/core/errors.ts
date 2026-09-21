export type ErrorKind =
  | "config"
  | "auth"
  | "filesystem"
  | "video"
  | "segmentation"
  | "sync"
  | "export"
  | "unknown";

export class StudioError extends Error {
  constructor(
    readonly kind: ErrorKind,
    message: string,
    readonly userMessage: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "StudioError";
  }
}

export function toStudioError(kind: ErrorKind, userMessage: string, cause: unknown): StudioError {
  if (cause instanceof StudioError) return cause;
  const message = cause instanceof Error ? cause.message : String(cause);
  return new StudioError(kind, message, userMessage, cause);
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: StudioError };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function fail<T>(error: StudioError): Result<T> {
  return { ok: false, error };
}

/** Wraps any async work so callers always receive a typed, user-readable result. */
export async function attempt<T>(
  kind: ErrorKind,
  userMessage: string,
  work: () => Promise<T>,
): Promise<Result<T>> {
  try {
    return ok(await work());
  } catch (cause) {
    return fail(toStudioError(kind, userMessage, cause));
  }
}
