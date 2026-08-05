import type { AnnouncementDeliveryInfo } from "@/lib/announcements.functions";

/**
 * Human-readable delivery summary for staff toasts after saving an
 * announcement. Returns null when nothing was sent or scheduled (draft).
 */
export function describeAnnouncementDelivery(d: AnnouncementDeliveryInfo | undefined): string | null {
  if (!d) return null;
  if (d.kind === "sent") {
    return `Notification sent to ${d.targeted} user${d.targeted === 1 ? "" : "s"} — ${d.pushSent} push delivered (${d.pushReachable} subscribed).`;
  }
  if (d.kind === "scheduled") {
    return `Scheduled — notifications go out at ${new Date(d.at).toLocaleString()}.`;
  }
  return null;
}
