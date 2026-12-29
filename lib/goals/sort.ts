/** Closed goals are finished: marked complete, or already at the target. */
export function isClosedGoal(item: {
  goal: { completedAt: string | null };
  progress: { status: string };
}): boolean {
  return Boolean(item.goal.completedAt) || item.progress.status === "achieved";
}

/**
 * Active / in-progress goals first, then Completed, Partial, and Missed.
 * Relative order within each group is preserved.
 */
export function sortGoalsActiveFirst<
  T extends {
    goal: { completedAt: string | null };
    progress: { status: string };
  },
>(items: T[]): T[] {
  const active: T[] = [];
  const closed: T[] = [];
  for (const item of items) {
    if (isClosedGoal(item)) closed.push(item);
    else active.push(item);
  }
  return [...active, ...closed];
}
