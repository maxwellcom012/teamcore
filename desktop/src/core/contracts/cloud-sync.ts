import type { Result } from "../errors";
import type { TelestrationScene } from "./telestration-engine";

export interface StudioSession {
  readonly userId: string;
  readonly email: string | null;
  readonly accessToken: string;
}

/** Layer 5 — cloud synchronisation against the existing TeamCore backend. */
export interface CloudAuth {
  readonly id: string;
  configured(): boolean;
  currentSession(): Promise<Result<StudioSession | null>>;
  signIn(email: string, password: string): Promise<Result<StudioSession>>;
  signOut(): Promise<Result<void>>;
}

export interface MatchSummary {
  readonly id: string;
  readonly label: string;
  readonly playedAt: string | null;
}

export interface CloudSync {
  readonly id: string;
  listMatches(limit?: number): Promise<Result<readonly MatchSummary[]>>;
  /** Queued while offline, flushed when a session and network are available. */
  queueScene(scene: TelestrationScene): Result<void>;
  pendingCount(): number;
  flush(): Promise<Result<number>>;
}
