// Shared Recharts <Tooltip /> styling that respects the app theme (light/dark).
export const chartTooltipProps = {
  cursor: { fill: "hsl(var(--muted) / 0.3)" },
  contentStyle: {
    background: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    color: "hsl(var(--popover-foreground))",
    fontSize: 12,
  },
  labelStyle: { color: "hsl(var(--popover-foreground))" },
  itemStyle: { color: "hsl(var(--popover-foreground))" },
} as const;
