// DashboardFootballSection — shared placeholder section that renders
// the FootballPitch canvas with a legend. Every page uses the same
// wrapper markup for the pitch, so it lives here to avoid duplication.
//
// Composition only. No football logic, no data.
import { DashboardSection } from "./DashboardSection";
import { FootballPitch, PitchLegend } from "../football";
import type { PitchLegendItem } from "../football";

export interface DashboardFootballSectionProps {
  title?: string;
  description?: string;
  legend: readonly PitchLegendItem[];
  note?: string;
}

export function DashboardFootballSection({
  title = "Football Visualizations",
  description = "Pitch canvas — layers render when prepared visualization data is available.",
  legend,
  note = "No prepared visualization data provided.",
}: DashboardFootballSectionProps) {
  return (
    <DashboardSection title={title} description={description}>
      <div className="flex flex-col gap-3">
        <FootballPitch />
        <PitchLegend items={legend} />
        <p className="text-xs text-muted-foreground">{note}</p>
      </div>
    </DashboardSection>
  );
}
