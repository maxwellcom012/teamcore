import { useState } from "react";
import { Info, ShieldAlert, Activity, TrendingUp, HeartPulse } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/**
 * Small info button that opens a scientific, player-friendly guide explaining
 * what training load is, how ACWR / Monotony / Strain are read, and why honest
 * RPE answers keep the player safe from injury.
 */
export function PlayerLoadGuideButton() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5">
          <Info className="h-4 w-4" />
          What is player load?
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            Understanding your training load
          </DialogTitle>
          <DialogDescription>
            A short guide to what these numbers mean — and why honest answers protect you from
            injury.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 text-sm">
          <section className="rounded-lg border border-border/60 bg-muted/30 p-3">
            <div className="mb-1 flex items-center gap-2 font-medium">
              <TrendingUp className="h-4 w-4 text-primary" />
              Session load = RPE × duration
            </div>
            <p className="text-muted-foreground">
              After each session you rate how hard it felt on a 0–10 scale (RPE). We multiply that
              by session minutes. This is the well-established sRPE method used across professional
              sport.
            </p>
          </section>

          <section className="rounded-lg border border-border/60 p-3">
            <div className="mb-1 font-medium">Acute vs Chronic (ACWR)</div>
            <ul className="ml-4 list-disc space-y-1 text-muted-foreground">
              <li>
                <span className="font-medium text-foreground">Acute (7d)</span> — this week&rsquo;s
                load.
              </li>
              <li>
                <span className="font-medium text-foreground">Chronic (28d)</span> — your 4-week
                baseline fitness.
              </li>
              <li>
                <span className="font-medium text-foreground">ACWR</span> ratio:
                <br />
                <span className="ml-2">
                  0.8 – 1.3 → <span className="text-emerald-600">sweet spot</span>
                </span>
                <br />
                <span className="ml-2">
                  &lt; 0.8 → <span className="text-amber-600">undertrained</span> (deconditioning
                  risk)
                </span>
                <br />
                <span className="ml-2">
                  1.3 – 1.5 → <span className="text-amber-600">caution</span>
                </span>
                <br />
                <span className="ml-2">
                  &gt; 1.5 → <span className="text-destructive">high injury risk</span>
                </span>
              </li>
            </ul>
          </section>

          <section className="rounded-lg border border-border/60 p-3">
            <div className="mb-1 font-medium">Monotony &amp; Strain</div>
            <p className="text-muted-foreground">
              <span className="font-medium text-foreground">Monotony</span> ≥ 2 means every day
              looks the same — no recovery variation. Combined with high weekly load it produces{" "}
              <span className="font-medium text-foreground">Strain</span>, which research links to
              overtraining and illness.
            </p>
          </section>

          <section className="rounded-lg border border-destructive/40 bg-destructive/5 p-3">
            <div className="mb-1 flex items-center gap-2 font-medium text-destructive">
              <ShieldAlert className="h-4 w-4" />
              Why honesty matters
            </div>
            <p className="text-muted-foreground">
              These numbers exist{" "}
              <span className="font-medium text-foreground">for your safety</span>, not to judge
              you. If you under-report RPE to look tougher, or over-report to skip a session, the
              system loses its ability to flag injury risk — and the first person hurt is you.
            </p>
            <p className="mt-2 text-muted-foreground">
              Rate what you actually felt during the session, at the effort level you experienced.
              Your medical and coaching staff use this to plan safe loads and prevent avoidable
              injuries.
            </p>
          </section>

          <section className="rounded-lg border border-border/60 p-3">
            <div className="mb-1 flex items-center gap-2 font-medium">
              <HeartPulse className="h-4 w-4 text-primary" />
              Reading your risk badge
            </div>
            <ul className="ml-4 list-disc space-y-1 text-muted-foreground">
              <li>
                <span className="text-emerald-600 font-medium">Low</span> — well-managed load, keep
                it up.
              </li>
              <li>
                <span className="text-amber-600 font-medium">Moderate</span> — pay attention to
                sleep, wellness, nutrition.
              </li>
              <li>
                <span className="text-destructive font-medium">High</span> — speak to your coach /
                medical staff before the next intense session.
              </li>
            </ul>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
