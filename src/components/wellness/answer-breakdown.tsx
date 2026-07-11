import { Badge } from "@/components/ui/badge";
import { labelForAnswer, shortLabelFor } from "@/components/wellness/wellness-labels";

export type BreakdownAnswer = {
  question_key: string;
  question_label?: string | null;
  value: number;
};

export function AnswerBreakdown({
  answers,
  compact = false,
}: {
  answers: BreakdownAnswer[];
  compact?: boolean;
}) {
  if (!answers?.length) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {answers.map((a, i) => (
        <Badge
          key={`${a.question_key}-${i}`}
          variant="secondary"
          className="gap-1 font-normal"
        >
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            {shortLabelFor(a.question_key, a.question_label ?? a.question_key)}
          </span>
          <span className={compact ? "text-xs" : "text-xs font-medium"}>
            {labelForAnswer(a.question_key, a.value)}
          </span>
        </Badge>
      ))}
    </div>
  );
}
