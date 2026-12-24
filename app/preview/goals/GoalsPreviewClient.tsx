"use client"

import { GoalCard, type GoalWithProgress } from "@/components/goals/GoalCard"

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
        {SAMPLE_GOALS.map((item) => (
          <GoalCard
            key={item.goal.id}
            item={item}
            onEdit={() => undefined}
            onComplete={() => undefined}
            onDelete={() => undefined}
          />
        ))}
      </div>
    </div>
  )
}
