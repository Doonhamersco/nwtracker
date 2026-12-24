"use client"

import { useMemo, useState } from "react"
import { Banknote } from "lucide-react"
import { Card } from "@/components/ui/Card"
import { gbp } from "@/components/plan/money"
import {
  forecastTakeHome,
  type ForecastAssumptions,
} from "@/lib/engine/police-pay"

function todayIso(): string {
  return new Date().toISOString().slice(0, 10)
}

export function TakeHomeForecast({
  assumptions,
}: {
  assumptions: ForecastAssumptions
}) {
  const [showMonths, setShowMonths] = useState(false)
  const forecast = useMemo(
    () => forecastTakeHome(todayIso(), assumptions),
    [assumptions]
  )
  const current = forecast.current
  const deduction = assumptions.monthlyPostTaxDeduction

  return (
    <Card className="p-0 overflow-hidden">
      <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
        <div className="flex items-center gap-2 text-accent">
          <Banknote size={18} />
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">
            Take-home forecast
          </h2>
        </div>
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-display text-3xl text-text">
              {gbp(current.breakdown.takeHomeAfterDeduction, 2)}
              <span className="ml-1 text-base text-muted">/ month now</span>
            </p>
            <p className="mt-1 text-sm text-muted">
              Point {current.payPoint} · {gbp(current.annualSalary)} · after{" "}
              {(assumptions.pensionRate * 100).toFixed(1)}% SPPA
              {assumptions.studentLoan ? ", Plan 4" : ""}
              {deduction > 0 ? `, and ${gbp(deduction)} gym & subscriptions` : ""}
            </p>
          </div>
          <p className="text-xs text-muted">
            Site take-home {gbp(current.breakdown.siteTakeHome, 2)} before the £
            {deduction.toFixed(0)} deduction
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-bg-base p-3 sm:grid-cols-5">
          {[
            ["Gross", current.breakdown.grossMonthly],
            ["Tax", current.breakdown.taxMonthly],
            ["NI", current.breakdown.niMonthly],
            ["Pension", current.breakdown.pensionMonthly],
            ["Student loan", current.breakdown.slMonthly],
          ].map(([label, value]) => (
            <div key={String(label)}>
              <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
              <p className="mt-1 font-mono text-text">{gbp(Number(value), 2)}</p>
            </div>
          ))}
        </div>

        {forecast.nextStepUps.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
              Upcoming step-ups
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {forecast.nextStepUps.map((step) => (
                <div
                  key={`${step.label}-${step.kind}`}
                  className="rounded-xl border border-border bg-bg-base px-3 py-2"
                >
                  <p className="text-sm text-text">
                    {step.label} · {step.kind === "award" ? "April pay award" : "September increment"}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-muted">
                    {gbp(step.annualSalary)} · {gbp(step.takeHomeAfterDeduction, 2)}/mo
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="overflow-x-auto border-t border-border">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-border bg-bg-base">
              {["Period", "Months", "Point", "Salary", "Gross/mo", "Take-home", "After deduction"].map(
                (heading) => (
                  <th
                    key={heading}
                    className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted"
                  >
                    {heading}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {forecast.periods.map((period) => (
              <tr key={`${period.startLabel}-${period.annualSalary}`} className="hover:bg-bg-hover">
                <td className="px-4 py-2.5 text-text">
                  {period.startLabel === period.endLabel
                    ? period.startLabel
                    : `${period.startLabel}–${period.endLabel}`}
                </td>
                <td className="px-4 py-2.5 text-muted">{period.months}</td>
                <td className="px-4 py-2.5 text-muted">{period.payPoint}</td>
                <td className="px-4 py-2.5 font-mono text-text">{gbp(period.annualSalary)}</td>
                <td className="px-4 py-2.5 font-mono text-muted">{gbp(period.grossMonthly, 2)}</td>
                <td className="px-4 py-2.5 font-mono text-text">{gbp(period.siteTakeHome, 2)}</td>
                <td className="px-4 py-2.5 font-mono text-text">
                  {gbp(period.takeHomeAfterDeduction, 2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="overflow-x-auto border-t border-border">
        <div className="flex items-center justify-between px-5 py-3">
          <h3 className="text-sm font-semibold text-text">Calendar year totals</h3>
          <button
            type="button"
            onClick={() => setShowMonths((value) => !value)}
            className="text-xs text-muted hover:text-text"
          >
            {showMonths ? "Hide month-by-month" : "Show month-by-month"}
          </button>
        </div>
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-y border-border bg-bg-base">
              {["Year", "Months", "Gross", "Site take-home", "After deduction", "Student loan"].map(
                (heading) => (
                  <th
                    key={heading}
                    className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted"
                  >
                    {heading}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {forecast.calendarYears.map((row) => (
              <tr key={row.year} className="hover:bg-bg-hover">
                <td className="px-4 py-2.5 text-text">{row.year}</td>
                <td className="px-4 py-2.5 text-muted">{row.months}</td>
                <td className="px-4 py-2.5 font-mono text-muted">{gbp(row.gross, 2)}</td>
                <td className="px-4 py-2.5 font-mono text-text">{gbp(row.siteTakeHome, 2)}</td>
                <td className="px-4 py-2.5 font-mono text-text">
                  {gbp(row.takeHomeAfterDeduction, 2)}
                </td>
                <td className="px-4 py-2.5 font-mono text-muted">{gbp(row.studentLoan, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showMonths && (
        <div className="max-h-96 overflow-auto border-t border-border">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-border bg-bg-base">
                {["Month", "Point", "Salary", "Take-home", "After deduction"].map((heading) => (
                  <th
                    key={heading}
                    className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-muted"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {forecast.months.map((row) => (
                <tr key={row.label} className="hover:bg-bg-hover">
                  <td className="px-4 py-2 text-text">{row.label}</td>
                  <td className="px-4 py-2 text-muted">{row.payPoint}</td>
                  <td className="px-4 py-2 font-mono text-muted">{gbp(row.annualSalary)}</td>
                  <td className="px-4 py-2 font-mono text-text">
                    {gbp(row.breakdown.siteTakeHome, 2)}
                  </td>
                  <td className="px-4 py-2 font-mono text-text">
                    {gbp(row.breakdown.takeHomeAfterDeduction, 2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
