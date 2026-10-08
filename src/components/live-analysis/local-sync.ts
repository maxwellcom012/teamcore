import {
  createLiveEvent,
  createLiveSession,
  saveLiveSequence,
  saveLiveSetup,
  saveLiveTiming,
} from "@/lib/live-analysis/live-analysis.functions";
import { syncLocalSession, type SyncApi } from "@/lib/live-analysis/local-sessions";

export const cloudSyncApi: SyncApi = {
  createSession: (v) => createLiveSession({ data: v }),
  saveSetup: (v) => saveLiveSetup({ data: v }),
  saveTiming: (v) => saveLiveTiming({ data: v }),
  sendEvent: (v) => createLiveEvent({ data: v }),
  sendSequence: (v) => saveLiveSequence({ data: v }),
};

export function syncDeviceSession(id: string) {
  return syncLocalSession(id, cloudSyncApi);
}
