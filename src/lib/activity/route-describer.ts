import type { TrackInput } from "./tracker";

export interface RouteDescription {
  base: TrackInput;
  domain: TrackInput[];
}

const MATCH_FEATURES: Record<string, { name: string; event?: TrackInput["eventType"] }> = {
  "": { name: "Match overview" },
  visualization: { name: "Match Visualization", event: "visualization_opened" },
  sequences: { name: "Sequences", event: "sequence_opened" },
  analysis: { name: "Match Analysis", event: "analysis_opened" },
  "time-breakdown": { name: "Time Breakdown", event: "analysis_opened" },
  tag: { name: "Tagging Workspace", event: "tagging_opened" },
  video: { name: "Match Video", event: "video_opened" },
  participation: { name: "Participation" },
  squad: { name: "Match Squad" },
  edit: { name: "Edit Match" },
};

const titleCase = (s: string) =>
  s
    .split(/[-_.]/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(" ");

/**
 * Maps the leaf route to a readable page name and the object being viewed.
 * Names of matches/players are resolved at report time, never stored here.
 */
export function describeRoute(
  routeId: string,
  params: Record<string, string | undefined>,
): RouteDescription {
  const id = routeId.replace(/^\/_authenticated/, "").replace(/\/$/, "") || "/";
  // Router ids are slash-separated; treat them as dotted file names.
  const top = id.split("/").filter(Boolean).join(".");

  if (top.startsWith("matches.$id") && params.id) {
    const sub = top.split(".").slice(2).join(".").replace(/^index$/, "");
    const f = MATCH_FEATURES[sub] ?? { name: titleCase(sub) };
    const base: TrackInput = {
      eventType: "page_view",
      pageName: f.name,
      feature: sub || "match",
      entityType: "match",
      entityId: params.id,
      matchId: params.id,
    };
    const domain: TrackInput[] = [{ eventType: "match_opened" }];
    if (f.event) domain.push({ eventType: f.event });
    return { base, domain };
  }

  if (top.startsWith("players.$id") && params.id) {
    const sub = top.split(".").slice(2).join(".").replace(/^index$/, "");
    return {
      base: {
        eventType: "page_view",
        pageName: sub ? `Player ${titleCase(sub)}` : "Player Profile",
        feature: "player_profile",
        entityType: "player",
        entityId: params.id,
        playerId: params.id,
      },
      domain: [{ eventType: "player_profile_opened" }],
    };
  }

  const raw = (top || "dashboard").replace(/\.index$/, "").replace(/\$[a-zA-Z]+/g, "");
  const feature = raw.split(".")[0] || "dashboard";
  return {
    base: {
      eventType: "page_view",
      pageName: titleCase(raw.replace(/\.$/, "")) || "Dashboard",
      feature,
    },
    domain: [],
  };
}
