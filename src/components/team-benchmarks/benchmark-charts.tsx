import { Bar, BarChart, CartesianGrid, LabelList, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import type { BenchmarkPlayer } from "@/lib/team-benchmarks";
import { formatBenchmarkValue } from "./format";

const chartConfig = {
  percentile: { label: "Percentile", color: "var(--color-chart-1)" },
};

export function BenchmarkTopFive({ rows, metricId, label }: { rows: BenchmarkPlayer[]; metricId: string; label: string }) {
  const data = rows
    .filter((p) => p.metrics[metricId]?.percentile != null)
    .slice(0, 5)
    .reverse()
    .map((p) => ({
      name: p.name,
      percentile: p.metrics[metricId]?.percentile ?? 0,
      display: formatBenchmarkValue(p.metrics[metricId]),
    }));
  if (data.length === 0) return <div className="py-16 text-center text-sm text-muted-foreground">Not tagged</div>;
  return (
    <ChartContainer config={chartConfig} className="h-[250px] w-full aspect-auto">
      <BarChart data={data} layout="vertical" margin={{ left: 12, right: 48 }}>
        <CartesianGrid horizontal={false} />
        <XAxis type="number" domain={[0, 100]} tickCount={5} />
        <YAxis type="category" dataKey="name" width={108} tickLine={false} axisLine={false} />
        <ChartTooltip content={<ChartTooltipContent labelKey="name" />} />
        <ReferenceLine x={50} stroke="var(--color-muted-foreground)" strokeDasharray="4 4" label={{ value: "Group average", position: "top", fontSize: 10, fill: "var(--color-muted-foreground)" }} />
        <Bar dataKey="percentile" name={`${label} rank`} fill="var(--color-percentile)" radius={[0, 3, 3, 0]}>
          <LabelList dataKey="display" position="right" className="fill-foreground" fontSize={11} />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
