"use client"

import { useEffect, useRef, useState } from "react"
import { ImagePlus, X } from "lucide-react"
import { parseGoalNumberInput } from "@/lib/goals/format"
import { type GoalOutcomeColor } from "@/lib/goals/outcome"

type MetricType = "NET_WORTH" | "LIFE_METRIC" | "ACCOUNT_CATEGORY" | "DEBT_PAYOFF"
type GoalDirection = "increase" | "decrease"

interface LiabilityAccount {
  id: string
  name: string
  type: "ASSET" | "LIABILITY"
}

export interface GoalFileMeta {
  id: string
  displayName: string
  mimeType: string
}

export interface GoalFormInitial {
  id: string
  name: string
  description: string | null
  targetValue: number
  targetDate: string
  metricType: MetricType
  direction: GoalDirection
  linkedCategory: string | null
  linkedAccountId: string | null
  linkedMetricId: string | null
  completedAt: string | null
  actualValue: number | null
  actualValueText: string | null
  outcomeColor: GoalOutcomeColor | null
  files: GoalFileMeta[]
}

interface GoalFormProps {
  initial?: GoalFormInitial
  defaultMarkCompleted?: boolean
  onSuccess: () => void
  onCancel: () => void
}

export const METRIC_TYPE_OPTIONS = [
  { value: "NET_WORTH", label: "Net Worth" },
  { value: "LIFE_METRIC", label: "Life Metric" },
  { value: "ACCOUNT_CATEGORY", label: "Account Category" },
  { value: "DEBT_PAYOFF", label: "Pay off debt" },
] as const

const ACCOUNT_CATEGORIES = [
  { value: "CASH", label: "Cash" },
  { value: "LIFETIME_ISA", label: "Lifetime ISA" },
  { value: "STOCKS_SHARES_ISA", label: "Stocks & Shares ISA" },
  { value: "ISA", label: "ISA" },
  { value: "CRYPTO", label: "Crypto" },
  { value: "VEHICLE", label: "Vehicle" },
  { value: "STUDENT_LOAN", label: "Student Loan" },
  { value: "PENSION", label: "Pension" },
  { value: "PROPERTY", label: "Property" },
  { value: "STOCKS", label: "Stocks" },
  { value: "OTHER_ASSET", label: "Other Asset" },
  { value: "OTHER_LIABILITY", label: "Other Liability" },
] as const

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]

interface PendingImage {
  file: File
  url: string
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10)
}

const OUTCOME_OPTIONS: Array<{
  value: GoalOutcomeColor
  label: string
  hint: string
  swatch: string
  selected: string
}> = [
  {
    value: "green",
    label: "Green",
    hint: "Hit the goal",
    swatch: "bg-completed-bright",
    selected: "border-completed bg-completed-bg text-completed",
  },
  {
    value: "orange",
    label: "Orange",
    hint: "Partial or close",
    swatch: "bg-partial-bright",
    selected: "border-partial bg-partial-bg text-partial",
  },
  {
    value: "red",
    label: "Red",
    hint: "Total fail",
    swatch: "bg-missed-bright",
    selected: "border-missed bg-missed-bg text-missed",
  },
]

function initialActualResult(initial?: GoalFormInitial): string {
  if (!initial) return ""
  if (initial.actualValueText) return initial.actualValueText
  if (initial.actualValue !== null && initial.actualValue !== undefined) {
    return String(initial.actualValue)
  }
  return ""
}

export function GoalForm({
  initial,
  defaultMarkCompleted = false,
  onSuccess,
  onCancel,
}: GoalFormProps) {
  const isEdit = Boolean(initial)
  const [name, setName] = useState(initial?.name ?? "")
  const [description, setDescription] = useState(initial?.description ?? "")
  const [targetValue, setTargetValue] = useState(
    initial ? String(initial.targetValue) : ""
  )
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? "")
  const [metricType, setMetricType] = useState<MetricType>(
    initial?.metricType ?? "NET_WORTH"
  )
  const [direction, setDirection] = useState<GoalDirection>(
    initial?.metricType === "DEBT_PAYOFF" ? "decrease" : (initial?.direction ?? "increase")
  )
  const [linkedCategory, setLinkedCategory] = useState(
    initial?.linkedCategory ?? "CASH"
  )
  const [linkedAccountId, setLinkedAccountId] = useState(
    initial?.linkedAccountId ?? ""
  )
  const [linkedMetricId] = useState(initial?.linkedMetricId ?? null)
  const [liabilityAccounts, setLiabilityAccounts] = useState<LiabilityAccount[]>([])
  const [isCompleted, setIsCompleted] = useState(
    Boolean(initial?.completedAt) || defaultMarkCompleted
  )
  const [completedAt, setCompletedAt] = useState(
    initial?.completedAt ?? todayIsoDate()
  )
  const [actualResult, setActualResult] = useState(initialActualResult(initial))
  const [outcomeColor, setOutcomeColor] = useState<GoalOutcomeColor>(
    initial?.outcomeColor ?? "green"
  )
  const [existingFiles, setExistingFiles] = useState<GoalFileMeta[]>(
    initial?.files ?? []
  )
  const [removedFileIds, setRemovedFileIds] = useState<string[]>([])
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([])
  const pendingImagesRef = useRef<PendingImage[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    pendingImagesRef.current = pendingImages
  }, [pendingImages])

  useEffect(() => {
    let cancelled = false
    fetch("/api/accounts")
      .then((res) => (res.ok ? res.json() : []))
      .then((rows: LiabilityAccount[]) => {
        if (!cancelled) {
          setLiabilityAccounts(rows.filter((account) => account.type === "LIABILITY"))
        }
      })
      .catch(() => {
        if (!cancelled) setLiabilityAccounts([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    return () => {
      pendingImagesRef.current.forEach((img) => URL.revokeObjectURL(img.url))
    }
  }, [])

  function addFiles(fileList: FileList | null) {
    if (!fileList) return
    const next: PendingImage[] = []
    for (const file of Array.from(fileList)) {
      const isImage =
        file.type.startsWith("image/") || ACCEPTED_IMAGE_TYPES.includes(file.type)
      if (!isImage) {
        setError("Only image files can be attached.")
        continue
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setError(`"${file.name}" is larger than 10 MB.`)
        continue
      }
      next.push({ file, url: URL.createObjectURL(file) })
    }
    if (next.length > 0) {
      setPendingImages((prev) => [...prev, ...next])
      setError(null)
    }
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  function removePending(url: string) {
    setPendingImages((prev) => {
      const match = prev.find((img) => img.url === url)
      if (match) URL.revokeObjectURL(match.url)
      return prev.filter((img) => img.url !== url)
    })
  }

  function removeExisting(id: string) {
    setExistingFiles((prev) => prev.filter((f) => f.id !== id))
    setRemovedFileIds((prev) => [...prev, id])
  }

  async function uploadImages(goalId: string) {
    for (const img of pendingImages) {
      const formData = new FormData()
      formData.append("file", img.file)
      formData.append("linkedToType", "GOAL")
      formData.append("linkedToId", goalId)
      const res = await fetch("/api/files", { method: "POST", body: formData })
      if (!res.ok) {
        const data = (await res.json()) as { error?: string; detail?: string }
        throw new Error(data.detail ?? data.error ?? "Failed to upload image")
      }
    }
  }

  async function deleteRemovedFiles() {
    for (const id of removedFileIds) {
      const res = await fetch(`/api/files/${id}`, { method: "DELETE" })
      if (!res.ok && res.status !== 204) {
        throw new Error("Failed to remove an image")
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setIsSubmitting(true)

    try {
      const parsedActual = actualResult.trim()
        ? parseGoalNumberInput(actualResult)
        : null
      if (isCompleted && actualResult.trim() && !parsedActual) {
        throw new Error("Enter the actual result as a number, for example 11.10.")
      }

      const body: Record<string, unknown> = {
        name: name.trim(),
        description: description.trim() || null,
        targetValue: parseFloat(targetValue),
        targetDate,
        completedAt: isCompleted ? completedAt : null,
        actualValue: isCompleted ? parsedActual?.value ?? null : null,
        actualValueText: isCompleted ? parsedActual?.text ?? null : null,
        outcomeColor: isCompleted ? outcomeColor : null,
        metricType,
        direction: metricType === "DEBT_PAYOFF" ? "decrease" : direction,
        linkedAccountId: metricType === "DEBT_PAYOFF" && linkedAccountId ? linkedAccountId : null,
      }

      if (metricType === "ACCOUNT_CATEGORY") {
        body.linkedCategory = linkedCategory
      }
      if (metricType === "LIFE_METRIC" && linkedMetricId) {
        body.linkedMetricId = linkedMetricId
      }

      const res = await fetch(isEdit ? `/api/goals/${initial!.id}` : "/api/goals", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })

      if (!res.ok) {
        const data = (await res.json()) as { error?: string; detail?: string }
        throw new Error(data.detail ?? data.error ?? "Failed to save goal")
      }

      const saved = (await res.json()) as { id: string }
      await deleteRemovedFiles()
      await uploadImages(saved.id)

      pendingImages.forEach((img) => URL.revokeObjectURL(img.url))
      setPendingImages([])
      onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred")
    } finally {
      setIsSubmitting(false)
    }
  }

  const inputClass =
    "w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-sm text-text placeholder:text-muted focus:outline-none focus:border-accent transition-colors"

  const labelClass = "block text-xs font-medium text-muted mb-1.5 uppercase tracking-wide"

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {error && (
        <div className="rounded-lg border border-negative/40 bg-negative/10 px-3 py-2 text-sm text-negative">
          {error}
        </div>
      )}

      <div>
        <label className={labelClass}>Goal Name *</label>
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Reach £100k net worth"
          className={inputClass}
        />
      </div>

      <div>
        <label className={labelClass}>Description</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Notes about this goal, or how you completed it…"
          rows={3}
          maxLength={1000}
          className={inputClass + " resize-none"}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Target Value *</label>
          <input
            type="number"
            required
            min="0"
            step="any"
            value={targetValue}
            onChange={(e) => setTargetValue(e.target.value)}
            placeholder={metricType === "DEBT_PAYOFF" ? "0" : "100000"}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Target Date *</label>
          <input
            type="date"
            required
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <label className={labelClass}>Metric Type *</label>
        <select
          value={metricType}
          onChange={(e) => {
            const next = e.target.value as MetricType
            setMetricType(next)
            if (next === "DEBT_PAYOFF") {
              setDirection("decrease")
              if (targetValue.trim() === "") setTargetValue("0")
            }
          }}
          className={inputClass}
        >
          {METRIC_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {metricType === "DEBT_PAYOFF" ? (
        <div className="flex flex-col gap-3">
          <p className="text-xs text-muted">
            Tracks the same debt total as the overview. The goal is complete when the balance
            is at or below the target. £0 means the debt is paid off.
          </p>
          <div>
            <label className={labelClass}>Loan account</label>
            <select
              value={linkedAccountId}
              onChange={(e) => setLinkedAccountId(e.target.value)}
              className={inputClass}
            >
              <option value="">All debt</option>
              {liabilityAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : (
        <div>
          <label className={labelClass}>Direction</label>
          <select
            value={direction}
            onChange={(e) => setDirection(e.target.value as GoalDirection)}
            className={inputClass}
          >
            <option value="increase">Increase toward target</option>
            <option value="decrease">Reduce toward target</option>
          </select>
        </div>
      )}

      {metricType === "ACCOUNT_CATEGORY" && (
        <div>
          <label className={labelClass}>Account Category *</label>
          <select
            value={linkedCategory}
            onChange={(e) => setLinkedCategory(e.target.value)}
            className={inputClass}
          >
            {ACCOUNT_CATEGORIES.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {cat.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label className={labelClass}>Images</label>
        <div className="flex flex-wrap gap-2">
          {existingFiles.map((file) => (
            <div
              key={file.id}
              className="relative h-20 w-20 overflow-hidden rounded-lg border border-border"
            >
              {file.mimeType.startsWith("image/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/files/${file.id}`}
                  alt={file.displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-bg-base p-1 text-center text-[10px] text-muted">
                  {file.displayName}
                </div>
              )}
              <button
                type="button"
                onClick={() => removeExisting(file.id)}
                aria-label={`Remove ${file.displayName}`}
                className="absolute right-1 top-1 rounded-full bg-black/70 p-0.5 text-white hover:bg-negative"
              >
                <X size={12} />
              </button>
            </div>
          ))}
          {pendingImages.map((img) => (
            <div
              key={img.url}
              className="relative h-20 w-20 overflow-hidden rounded-lg border border-border"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt={img.file.name} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => removePending(img.url)}
                aria-label={`Remove ${img.file.name}`}
                className="absolute right-1 top-1 rounded-full bg-black/70 p-0.5 text-white hover:bg-negative"
              >
                <X size={12} />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border-strong text-muted hover:border-accent hover:text-accent transition-colors"
          >
            <ImagePlus size={18} />
            <span className="text-[10px]">Add</span>
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
        />
      </div>

      <label className="flex items-start gap-3 rounded-lg border border-border bg-bg-base px-3 py-3 cursor-pointer">
        <input
          type="checkbox"
          checked={isCompleted}
          onChange={(e) => {
            setIsCompleted(e.target.checked)
            if (e.target.checked && !completedAt) {
              setCompletedAt(todayIsoDate())
            }
          }}
          className="mt-0.5 h-4 w-4 accent-accent"
        />
        <span className="flex-1">
          <span className="block text-sm font-medium text-text">
            Mark this goal as complete
          </span>
          <span className="mt-0.5 block text-xs text-muted">
            Records the date you finished it, plus the actual result and card colour.
          </span>
        </span>
      </label>

      {isCompleted && (
        <>
          <div>
            <label className={labelClass}>Completed On</label>
            <input
              type="date"
              required
              value={completedAt}
              onChange={(e) => setCompletedAt(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Actual Result</label>
            <input
              type="text"
              inputMode="decimal"
              value={actualResult}
              onChange={(e) => setActualResult(e.target.value)}
              placeholder={metricType === "LIFE_METRIC" ? "e.g. 11.10" : "e.g. 11.10"}
              className={inputClass}
            />
            <p className="mt-1.5 text-xs text-muted">
              What you actually scored or reached. Leave blank to keep the live current value.
            </p>
          </div>
          <fieldset>
            <legend className={labelClass}>Outcome Colour</legend>
            <div className="grid grid-cols-3 gap-2">
              {OUTCOME_OPTIONS.map((option) => {
                const selected = outcomeColor === option.value
                return (
                  <label
                    key={option.value}
                    className={`relative flex cursor-pointer flex-col gap-1 rounded-lg border px-3 py-2.5 transition-colors ${
                      selected
                        ? option.selected
                        : "border-border bg-bg-base text-text hover:bg-bg-hover"
                    }`}
                  >
                    <input
                      type="radio"
                      name="outcomeColor"
                      value={option.value}
                      checked={selected}
                      onChange={() => setOutcomeColor(option.value)}
                      className="sr-only"
                    />
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <span className={`h-2.5 w-2.5 rounded-full ${option.swatch}`} />
                      {option.label}
                    </span>
                    <span className={`text-[11px] ${selected ? "opacity-80" : "text-muted"}`}>
                      {option.hint}
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>
        </>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="text-muted hover:text-text hover:bg-bg-card rounded-lg px-3 py-2 text-sm transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="bg-accent text-bg-base rounded-lg px-4 py-2 text-sm hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isSubmitting
            ? "Saving…"
            : isEdit
              ? isCompleted
                ? "Save & Complete"
                : "Save Changes"
              : "Create Goal"}
        </button>
      </div>
    </form>
  )
}
