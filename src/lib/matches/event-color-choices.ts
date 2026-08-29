// Phase 2 — the palette colours an administrator may pick for a configured
// event. Values are the same semantic Tailwind class strings the built-in
// events already use, so palette/timeline rendering is unchanged.

export interface EventColorChoice {
  label: string;
  value: string;
}

export const EVENT_COLOR_CHOICES: EventColorChoice[] = [
  {
    label: "Blue",
    value: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
  },
  {
    label: "Sky",
    value: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  },
  {
    label: "Indigo",
    value: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  },
  {
    label: "Violet",
    value: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
  },
  {
    label: "Purple",
    value: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30",
  },
  {
    label: "Teal",
    value: "bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30",
  },
  {
    label: "Cyan",
    value: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
  },
  {
    label: "Emerald",
    value: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
  {
    label: "Lime",
    value: "bg-lime-500/15 text-lime-700 dark:text-lime-300 border-lime-500/30",
  },
  {
    label: "Amber",
    value: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  },
  {
    label: "Orange",
    value: "bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30",
  },
  {
    label: "Rose",
    value: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  },
  {
    label: "Red",
    value: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30",
  },
  {
    label: "Slate",
    value: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
  },
];
