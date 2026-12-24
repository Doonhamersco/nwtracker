"use client"

import { Card } from "@/components/ui/Card"
import { goalDateCaption } from "@/lib/goals/progress"

interface GoalProgress {
  currentValue: number
  baselineValue: number | null
  targetValue: number
  progressPercent: number | null
  isOnTrack: boolean | null
  projectedCompletionDate: string | null
  status: "on_track" | "at_risk" | "achieved" | "no_data"
}

interface GoalFile {
  id: string
  displayName: string
  mimeType: string
}

interface GoalRow {
  id: string
  name: string
  description: string | null
  targetValue: number
  targetDate: string
  metricType: "NET_WORTH" | "LIFE_METRIC" | "ACCOUNT_CATEGORY" | "DEBT_PAYOFF"
  direction: "increase" | "decrease"
  linkedMetricId: string | null
  linkedCategory: string | null
  linkedAccountId: string | null
  baselineValue: number | null
  baselineDate: string | null
  completedAt: string | null
  isActive: boolean
  createdAt: string
}

export interface GoalWithProgress {
  goal: GoalRow
  progress: GoalProgress
  files: GoalFile[]
}

interface GoalCardProps {
  item: GoalWithProgress
  onEdit: () => void
  onComplete: () => void
  onDelete: () => void
}

function formatValue(value: number, metricType: GoalRow["metricType"]): string {
  if (metricType !== "LIFE_METRIC" && value === 0) return "£0"
  if (value >= 1_000_000) {
    return "£" + (value / 1_000_000).toFixed(2) + "M"
  }
  if (value >= 1_000) {
    return "£" + value.toLocaleString("en-GB", { maximumFractionDigits: 0 })
  }
  return value.toLocaleString("en-GB", { maximumFractionDigits: 2 })
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

export function GoalCard({ item, onEdit, onComplete, onDelete }: GoalCardProps) {
  const { goal, progress, files = [] } = item
  const isCompleted = Boolean(goal.completedAt) || progress.status === "achieved"
  const STATUS_CONFIG = {
    achieved: { label: "Achieved", barColor: "bg-positive", badgeBg: "bg-positive/15 text-positive" },
    on_track: { label: "On Track", barColor: "bg-accent", badgeBg: "bg-accent/15 text-accent" },
    at_risk: { label: "At Risk", barColor: "bg-accent/60", badgeBg: "bg-accent/15 text-accent" },
    no_data: { label: "No Data", barColor: "bg-muted", badgeBg: "bg-muted/15 text-muted" },
  }
  const cfg = STATUS_CONFIG[isCompleted ? "achieved" : progress.status]
  const clampedPercent = isCompleted
    ? 100
    : Math.min(100, Math.max(0, progress.progressPercent ?? 0))
  const imageFiles = files.filter((f) => f.mimeType.startsWith("image/"))

  return (
    <Card variant={isCompleted ? "completed" : "default"} className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold truncate text-text">{goal.name}</h3>
          {goal.description && (
            <p className={`mt-0.5 text-sm line-clamp-3 ${isCompleted ? "text-text" : "text-muted"}`}>
              {goal.description}
            </p>
          )}
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            isCompleted
              ? "border border-completed/30 bg-completed/15 text-completed"
              : cfg.badgeBg
          }`}
        >
          {isCompleted ? "Completed" : cfg.label}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <div
          className={`flex-1 rounded-full h-2 overflow-hidden ${
            isCompleted ? "bg-completed-track" : "bg-border"
          }`}
        >
          <div
            className={`h-full rounded-full transition-all ${
              isCompleted ? "bg-completed-bright" : cfg.barColor
            }`}
            style={{ width: `${clampedPercent}%` }}
          />
        </div>
        <span
          className={`shrink-0 text-sm font-medium w-10 text-right ${
            isCompleted ? "text-completed" : "text-muted"
          }`}
        >
          {isCompleted || progress.progressPercent !== null
            ? `${Math.round(clampedPercent)}%`
            : "—"}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="flex flex-col gap-0.5">
          <span className="text-muted uppercase tracking-wide">Current</span>
          <span className="font-semibold text-text">
            {formatValue(progress.currentValue, goal.metricType)}
          </span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-muted uppercase tracking-wide">Target</span>
          <span className="font-semibold text-text">
            {formatValue(progress.targetValue, goal.metricType)}
          </span>
          <span className="text-muted">by {formatDate(goal.targetDate)}</span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-muted uppercase tracking-wide">
            {isCompleted ? "Completed" : "Projected"}
          </span>
          <span className="font-semibold text-text">
            {goalDateCaption({
              isCompleted,
              completedAt: goal.completedAt,
              projectedCompletionDate: progress.projectedCompletionDate,
              formatDate,
            })}
          </span>
        </div>
      </div>

      {imageFiles.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {imageFiles.map((file) => (
            <a
              key={file.id}
              href={`/api/files/${file.id}`}
              target="_blank"
              rel="noreferrer"
              className={`h-16 w-16 overflow-hidden rounded-lg border ${
                isCompleted ? "border-completed-border" : "border-border"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/files/${file.id}`}
                alt={file.displayName}
                className="h-full w-full object-cover"
              />
            </a>
          ))}
        </div>
      )}

      <div
        className={`flex items-center justify-between gap-2 border-t pt-3 ${
          isCompleted ? "border-completed-border" : "border-border"
        }`}
      >
        <button
          type="button"
          onClick={onDelete}
          className={`text-sm transition-colors px-2 py-1.5 rounded-lg hover:text-negative hover:bg-negative/10 ${
            isCompleted ? "text-text" : "text-muted"
          }`}
        >
          Delete
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onEdit}
            className="text-sm font-medium px-3 py-1.5 rounded-lg border border-border-strong text-text hover:bg-bg-hover transition-colors"
          >
            Edit
          </button>
          {!isCompleted && (
            <button
              type="button"
              onClick={onComplete}
              className="text-sm font-medium bg-accent text-bg-base px-3 py-1.5 rounded-lg hover:bg-accent-hover transition-colors"
            >
              Complete
            </button>
          )}
        </div>
      </div>
    </Card>
  )
}
