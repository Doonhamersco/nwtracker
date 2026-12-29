"use client"

import { GoalCard, type GoalWithProgress } from "@/components/goals/GoalCard"
import { GoalForm } from "@/components/goals/GoalForm"
import { sortGoalsActiveFirst } from "@/lib/goals/sort"

const SAMPLE_GOALS: GoalWithProgress[] = [
  {
    goal: {
      id: "car",
      name: "Buy my first car.",
      description: "I want my first car for my independence.",
      targetValue: 8000,
      targetDate: "2027-06-13",
      metricType: "LIFE_METRIC",
      direction: "increase",
      linkedMetricId: null,
      linkedCategory: null,
      linkedAccountId: null,
      baselineValue: 0,
      baselineDate: "2026-01-01",
      completedAt: "2026-08-27",
      actualValue: null,
      actualValueText: null,
      outcomeColor: null,
      isActive: true,
      createdAt: "2026-01-01T09:00:00.000Z",
    },
    progress: {
      currentValue: 8000,
      baselineValue: 0,
      targetValue: 8000,
      progressPercent: 100,
      isOnTrack: true,
      projectedCompletionDate: "2026-08-27",
      status: "achieved",
    },
    files: [],
  },
  {
    goal: {
      id: "police",
      name: "Get into the Police.",
      description: "Get into Police Scotland.",
      targetValue: 1,
      targetDate: "2026-08-31",
      metricType: "LIFE_METRIC",
      direction: "increase",
      linkedMetricId: null,
      linkedCategory: null,
      linkedAccountId: null,
      baselineValue: 0,
      baselineDate: "2026-01-01",
      completedAt: "2026-08-31",
      actualValue: null,
      actualValueText: null,
      outcomeColor: null,
      isActive: true,
      createdAt: "2026-01-01T09:00:00.000Z",
    },
    progress: {
      currentValue: 1,
      baselineValue: 0,
      targetValue: 1,
      progressPercent: 100,
      isOnTrack: true,
      projectedCompletionDate: "2026-08-31",
      status: "achieved",
    },
    files: [],
  },
  {
    goal: {
      id: "hit-90",
      name: "Hit 90kg",
      description: null,
      targetValue: 90,
      targetDate: "2027-03-01",
      metricType: "LIFE_METRIC",
      direction: "increase",
      linkedMetricId: "weight",
      linkedCategory: null,
      linkedAccountId: null,
      baselineValue: 82,
      baselineDate: "2026-01-01",
      completedAt: null,
      actualValue: null,
      actualValueText: null,
      outcomeColor: null,
      isActive: true,
      createdAt: "2026-01-01T09:00:00.000Z",
    },
    progress: {
      currentValue: 82,
      baselineValue: 82,
      targetValue: 90,
      progressPercent: null,
      isOnTrack: null,
      projectedCompletionDate: null,
      status: "no_data",
    },
    files: [],
  },
  {
    goal: {
      id: "training",
      name: "Pass my Police Training.",
      description: "Successfully complete my 18 weeks training at Tulliallan.",
      targetValue: 18,
      targetDate: "2027-01-15",
      metricType: "LIFE_METRIC",
      direction: "increase",
      linkedMetricId: null,
      linkedCategory: null,
      linkedAccountId: null,
      baselineValue: 0,
      baselineDate: "2026-09-01",
      completedAt: null,
      actualValue: null,
      actualValueText: null,
      outcomeColor: null,
      isActive: true,
      createdAt: "2026-09-01T09:00:00.000Z",
    },
    progress: {
      currentValue: 4,
      baselineValue: 0,
      targetValue: 18,
      progressPercent: 22,
      isOnTrack: true,
      projectedCompletionDate: "2027-01-10",
      status: "on_track",
    },
    files: [],
  },
  {
    goal: {
      id: "bleep",
      name: "12+ on Bleep Test 2 at Tulliallan.",
      description: "I got 11.10 on the first attempt, I want 12 for the next one.",
      targetValue: 12,
      targetDate: "2027-01-22",
      metricType: "LIFE_METRIC",
      direction: "increase",
      linkedMetricId: null,
      linkedCategory: null,
      linkedAccountId: null,
      baselineValue: 0,
      baselineDate: "2026-11-01",
      completedAt: "2026-11-27",
      actualValue: 11.1,
      actualValueText: "11.10",
      outcomeColor: "orange",
      isActive: true,
      createdAt: "2026-11-01T09:00:00.000Z",
    },
    progress: {
      currentValue: 11.1,
      baselineValue: 0,
      targetValue: 12,
      progressPercent: (11.1 / 12) * 100,
      isOnTrack: false,
      projectedCompletionDate: null,
      status: "achieved",
    },
    files: [],
  },
  {
    goal: {
      id: "missed",
      name: "Hit the range standard.",
      description: "Did not meet the pass mark.",
      targetValue: 40,
      targetDate: "2026-12-01",
      metricType: "LIFE_METRIC",
      direction: "increase",
      linkedMetricId: null,
      linkedCategory: null,
      linkedAccountId: null,
      baselineValue: 0,
      baselineDate: "2026-10-01",
      completedAt: "2026-12-01",
      actualValue: 18,
      actualValueText: "18",
      outcomeColor: "red",
      isActive: true,
      createdAt: "2026-10-01T09:00:00.000Z",
    },
    progress: {
      currentValue: 18,
      baselineValue: 0,
      targetValue: 40,
      progressPercent: 45,
      isOnTrack: false,
      projectedCompletionDate: null,
      status: "achieved",
    },
    files: [],
  },
]

export function GoalsPreviewClient() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight text-text">Goals</h1>
          <p className="mt-1 text-sm text-muted">
            Track progress toward your life targets
          </p>
        </div>
        <button
          type="button"
          className="bg-accent text-bg-base rounded-lg px-4 py-2 text-sm hover:bg-accent-hover transition-colors"
        >
          + New Goal
        </button>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {sortGoalsActiveFirst(SAMPLE_GOALS).map((item) => (
          <GoalCard
            key={item.goal.id}
            item={item}
            onEdit={() => undefined}
            onComplete={() => undefined}
            onDelete={() => undefined}
          />
        ))}
      </div>
      <div className="rounded-2xl border border-border bg-bg-card p-5">
        <h2 className="mb-4 text-base font-semibold text-text">Close Goal</h2>
        <GoalForm
          defaultMarkCompleted
          initial={{
            id: "bleep",
            name: "12+ on Bleep Test 2 at Tulliallan.",
            description: "I got 11.10 on the first attempt, I want 12 for the next one.",
            targetValue: 12,
            targetDate: "2027-01-22",
            metricType: "LIFE_METRIC",
            direction: "increase",
            linkedCategory: null,
            linkedAccountId: null,
            linkedMetricId: null,
            completedAt: "2026-11-27",
            actualValue: 11.1,
            actualValueText: "11.10",
            outcomeColor: "orange",
            files: [],
          }}
          onSuccess={() => undefined}
          onCancel={() => undefined}
        />
      </div>
    </div>
  )
}
