import {
  goalOutcomeColorEnum,
  type GoalOutcomeColor,
} from "@/db/schema";

export { goalOutcomeColorEnum, type GoalOutcomeColor };

export function isGoalOutcomeColor(value: unknown): value is GoalOutcomeColor {
  return (
    typeof value === "string" &&
    (goalOutcomeColorEnum as readonly string[]).includes(value)
  );
}

/** Closed goals without a stored colour stay green so existing completed cards do not change. */
export function resolvedOutcomeColor(goal: {
  completedAt: string | null;
  outcomeColor?: string | null;
}): GoalOutcomeColor | null {
  if (!goal.completedAt) return null;
  return isGoalOutcomeColor(goal.outcomeColor) ? goal.outcomeColor : "green";
}

export function outcomeBadgeLabel(color: GoalOutcomeColor): string {
  if (color === "orange") return "Partial";
  if (color === "red") return "Missed";
  return "Completed";
}

export function outcomeDateLabel(color: GoalOutcomeColor): string {
  return color === "green" ? "Completed" : "Finished";
}

export const OUTCOME_CARD_STYLES: Record<
  GoalOutcomeColor,
  {
    variant: "completed" | "partial" | "missed";
    badge: string;
    bar: string;
    track: string;
    percent: string;
    border: string;
  }
> = {
  green: {
    variant: "completed",
    badge: "border border-completed/30 bg-completed/15 text-completed",
    bar: "bg-completed-bright",
    track: "bg-completed-track",
    percent: "text-completed",
    border: "border-completed-border",
  },
  orange: {
    variant: "partial",
    badge: "border border-partial/30 bg-partial/15 text-partial",
    bar: "bg-partial-bright",
    track: "bg-partial-track",
    percent: "text-partial",
    border: "border-partial-border",
  },
  red: {
    variant: "missed",
    badge: "border border-missed/30 bg-missed/15 text-missed",
    bar: "bg-missed-bright",
    track: "bg-missed-track",
    percent: "text-missed",
    border: "border-missed-border",
  },
};
