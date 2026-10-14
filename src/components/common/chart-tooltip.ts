// Shared Recharts <Tooltip /> styling that respects the app theme (light/dark).
export const chartTooltipProps = {
  cursor: { fill: "color-mix(in oklab, var(--muted) 30%, transparent)" },
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    color: "var(--popover-foreground)",
    fontSize: 12,
  },
  labelStyle: { color: "var(--popover-foreground)" },
  itemStyle: { color: "var(--popover-foreground)" },
} as const;
