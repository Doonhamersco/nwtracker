"use client"

import { Card } from "@/components/ui/Card"
import { formatGoalProgressPercent, formatGoalValue } from "@/lib/goals/format"
import {
  OUTCOME_CARD_STYLES,
  outcomeBadgeLabel,
  outcomeDateLabel,
  resolvedOutcomeColor,
  type GoalOutcomeColor,
} from "@/lib/goals/outcome"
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
  actualValue: number | null
  actualValueText: string | null
  outcomeColor: GoalOutcomeColor | null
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

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

export function GoalCard({ item, onEdit, onComplete, onDelete }: GoalCardProps) {
  const { goal, progress, files = [] } = item
  const recordedResult = goal.actualValue !== null && goal.actualValue !== undefined
  const outcomeColor =
    resolvedOutcomeColor(goal) ??
    (progress.status === "achieved" ? "green" : null)
  const isClosed = Boolean(goal.completedAt) || progress.status === "achieved"
  const outcomeStyle = outcomeColor ? OUTCOME_CARD_STYLES[outcomeColor] : null
  const STATUS_CONFIG = {
    achieved: { label: "Achieved", barColor: "bg-positive", badgeBg: "bg-positive/15 text-positive" },
    on_track: { label: "On Track", barColor: "bg-accent", badgeBg: "bg-accent/15 text-accent" },
    at_risk: { label: "At Risk", barColor: "bg-accent/60", badgeBg: "bg-accent/15 text-accent" },
    no_data: { label: "No Data", barColor: "bg-muted", badgeBg: "bg-muted/15 text-muted" },
  }
  const cfg = STATUS_CONFIG[isClosed ? "achieved" : progress.status]
  const clampedPercent = isClosed && !recordedResult
    ? 100
    : Math.min(100, Math.max(0, progress.progressPercent ?? 0))
  const imageFiles = files.filter((f) => f.mimeType.startsWith("image/"))
  const currentDisplay = formatGoalValue(
    progress.currentValue,
    goal.metricType,
    recordedResult ? goal.actualValueText : null
  )

  return (
    <Card variant={outcomeStyle?.variant ?? "default"} className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold truncate text-text">{goal.name}</h3>
          {goal.description && (
            <p className={`mt-0.5 text-sm line-clamp-3 ${isClosed ? "text-text" : "text-muted"}`}>
              {goal.description}
            </p>
          )}
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            outcomeStyle ? outcomeStyle.badge : cfg.badgeBg
          }`}
        >
          {outcomeColor ? outcomeBadgeLabel(outcomeColor) : cfg.label}
        </span>
      </div>

      <div className="flex items-center gap-3">
        <div
          className={`flex-1 rounded-full h-2 overflow-hidden ${
            outcomeStyle ? outcomeStyle.track : "bg-border"
          }`}
        >
          <div
            className={`h-full rounded-full transition-all ${
              outcomeStyle ? outcomeStyle.bar : cfg.barColor
            }`}
            style={{ width: `${clampedPercent}%` }}
          />
        </div>
        <span
          className={`shrink-0 text-sm font-medium min-w-10 text-right ${
            outcomeStyle ? outcomeStyle.percent : "text-muted"
          }`}
        >
          {isClosed || progress.progressPercent !== null
            ? formatGoalProgressPercent(clampedPercent)
            : "—"}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="flex flex-col gap-0.5">
          <span className="text-muted uppercase tracking-wide">
            {recordedResult && isClosed ? "Actual" : "Current"}
          </span>
          <span className="font-semibold text-text">{currentDisplay}</span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-muted uppercase tracking-wide">Target</span>
          <span className="font-semibold text-text">
            {formatGoalValue(progress.targetValue, goal.metricType)}
          </span>
          <span className="text-muted">by {formatDate(goal.targetDate)}</span>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-muted uppercase tracking-wide">
            {outcomeColor ? outcomeDateLabel(outcomeColor) : isClosed ? "Completed" : "Projected"}
          </span>
          <span className="font-semibold text-text">
            {goalDateCaption({
              isCompleted: isClosed,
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
                outcomeStyle ? outcomeStyle.border : "border-border"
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
          outcomeStyle ? outcomeStyle.border : "border-border"
        }`}
      >
        <button
          type="button"
          onClick={onDelete}
          className={`text-sm transition-colors px-2 py-1.5 rounded-lg hover:text-negative hover:bg-negative/10 ${
            isClosed ? "text-text" : "text-muted"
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
          {!isClosed && (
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
