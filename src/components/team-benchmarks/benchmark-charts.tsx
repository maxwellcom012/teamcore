import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, Scatter, ScatterChart, XAxis, YAxis, ZAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import type { BenchmarkGroup, BenchmarkPlayer } from "@/lib/team-benchmarks";

const chartConfig = {
  percentile: { label: "Percentile", color: "var(--color-chart-1)" },
  player: { label: "Player", color: "var(--color-chart-2)" },
};

export function BenchmarkTopFive({ rows, metricId, label }: { rows: BenchmarkPlayer[]; metricId: string; label: string }) {
  const data = rows
    .filter((p) => p.metrics[metricId]?.percentile != null)
    .slice(0, 5)
    .reverse()
    .map((p) => ({ name: p.name, percentile: p.metrics[metricId]?.percentile ?? 0 }));
  if (data.length === 0) return <div className="py-16 text-center text-sm text-muted-foreground">Not tagged</div>;
  return (
    <ChartContainer config={chartConfig} className="h-[250px] w-full aspect-auto">
      <BarChart data={data} layout="vertical" margin={{ left: 12, right: 18 }}>
        <CartesianGrid horizontal={false} />
        <XAxis type="number" domain={[0, 100]} tickCount={5} />
        <YAxis type="category" dataKey="name" width={108} tickLine={false} axisLine={false} />
        <ChartTooltip content={<ChartTooltipContent labelKey="name" />} />
        <ReferenceLine x={50} stroke="var(--color-muted-foreground)" strokeDasharray="4 4" />
        <Bar dataKey="percentile" name={`${label} percentile`} fill="var(--color-percentile)" radius={[0, 3, 3, 0]} />
      </BarChart>
    </ChartContainer>
  );
}

export function BenchmarkScatter({ rows, group }: { rows: BenchmarkPlayer[]; group: BenchmarkGroup }) {
  const data = rows.flatMap((p) => {
    const x = p.metrics[group.scatter.x]?.value;
    const y = p.metrics[group.scatter.y]?.value;
    return x == null || y == null ? [] : [{ name: p.name, x, y, minutes: p.minutes }];
  });
  if (data.length === 0) return <div className="py-16 text-center text-sm text-muted-foreground">Not tagged</div>;
  return (
    <ChartContainer config={chartConfig} className="h-[250px] w-full aspect-auto">
      <ScatterChart margin={{ left: 4, right: 18, top: 8, bottom: 14 }}>
        <CartesianGrid />
        <XAxis type="number" dataKey="x" name={group.scatter.xLabel} tickLine={false} label={{ value: group.scatter.xLabel, position: "insideBottom", offset: -10 }} />
        <YAxis type="number" dataKey="y" name={group.scatter.yLabel} tickLine={false} width={38} />
        <ZAxis type="number" dataKey="minutes" range={[60, 220]} />
        <ChartTooltip cursor={{ strokeDasharray: "4 4" }} content={<ChartTooltipContent labelKey="name" />} />
        <Scatter data={data} fill="var(--color-player)">
          {data.map((row) => <Cell key={row.name} fill="var(--color-player)" />)}
        </Scatter>
      </ScatterChart>
    </ChartContainer>
  );
}
