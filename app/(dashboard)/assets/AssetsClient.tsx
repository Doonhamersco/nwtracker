"use client"

import { useState } from "react"
import Link from "next/link"
import { MovementFigure } from "@/components/accounts/MovementFigure"
import { useAccentColor } from "@/components/layout/ProfileProvider"
import type { AccountMovement } from "@/lib/engine/account-movement"
import {
  EDIT_ACCOUNT_CATEGORIES,
  accountCategoryLabel,
  addAccountHref,
  groupAccountsBySection,
} from "@/lib/accounts/categories"

export interface AccountWithHistory {
  id: string
  name: string
  type: "ASSET" | "LIABILITY"
  category: string
  currencyCode: string
  institution: string | null
  currentNative: number | null
  currentGbp: number | null
  momChange: AccountMovement
  threeMonthChange: AccountMovement
}

interface AssetsClientProps {
  accounts: AccountWithHistory[]
  lastSnapshotDate: string | null
  lastSnapshotId: string | null
}

function fmt(value: number): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: 0,
  }).format(value)
}

function Section({
  title,
  accounts,
  color,
  addCategory,
  onCategoryChange,
}: {
  title: string
  accounts: AccountWithHistory[]
  color: string
  addCategory?: string | null
  onCategoryChange: (id: string, category: string) => void
}) {
  return (
    <>
      <tr>
        <td
          colSpan={6}
          className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider`}
          style={{ color, backgroundColor: `${color}10` }}
        >
          {title}
          <span className="ml-2 font-normal normal-case tracking-normal text-muted">
            ({accounts.length})
          </span>
        </td>
      </tr>
      {accounts.length === 0 ? (
        <tr className="border-b border-border">
          <td colSpan={6} className="px-4 py-3 text-sm text-muted">
            No {title} accounts yet.{" "}
            {addCategory && (
              <Link href={addAccountHref(addCategory)} className="text-accent hover:text-accent-hover">
                Add a {title} account
              </Link>
            )}
          </td>
        </tr>
      ) : (
        accounts
          .slice()
          .sort((a, b) => (b.currentGbp ?? 0) - (a.currentGbp ?? 0))
          .map((acc) => (
            <tr
              key={acc.id}
              className="border-b border-border hover:bg-bg-hover transition-colors"
            >
              <td className="px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-text">{acc.name}</p>
                  {acc.institution && (
                    <p className="text-xs text-muted">{acc.institution}</p>
                  )}
                </div>
              </td>
              <td className="px-4 py-3">
                <select
                  aria-label={`Category for ${acc.name}`}
                  value={acc.category}
                  onChange={(event) => onCategoryChange(acc.id, event.target.value)}
                  className="max-w-[12rem] rounded-lg border border-border bg-bg-base px-2 py-1 text-xs text-text"
                >
                  {EDIT_ACCOUNT_CATEGORIES.map((category) => (
                    <option key={category.value} value={category.value}>
                      {category.label}
                    </option>
                  ))}
                  {!EDIT_ACCOUNT_CATEGORIES.some((category) => category.value === acc.category) && (
                    <option value={acc.category}>{accountCategoryLabel(acc.category)}</option>
                  )}
                </select>
              </td>
              <td className="px-4 py-3 text-xs text-muted font-mono text-right">
                {acc.currencyCode !== "GBP" && acc.currentNative !== null
                  ? `${acc.currentNative.toFixed(6)} ${acc.currencyCode}`
                  : "—"}
              </td>
              <td className="px-4 py-3 text-right">
                <span
                  className={`font-mono text-sm font-medium ${
                    acc.type === "LIABILITY" ? "text-negative" : "text-text"
                  }`}
                >
                  {acc.currentGbp !== null
                    ? (acc.type === "LIABILITY" ? "-" : "") + fmt(acc.currentGbp)
                    : "—"}
                </span>
              </td>
              <td className="px-4 py-3 text-right">
                <MovementFigure movement={acc.momChange} />
              </td>
              <td className="px-4 py-3 text-right">
                <MovementFigure movement={acc.threeMonthChange} />
              </td>
            </tr>
          ))
      )}
    </>
  )
}

export function AssetsClient({ accounts, lastSnapshotDate, lastSnapshotId }: AssetsClientProps) {
  const accentColor = useAccentColor()
  const [rows, setRows] = useState(accounts)
  const [error, setError] = useState<string | null>(null)
  const { assets: assetSections, liabilities } = groupAccountsBySection(rows)

  const assetRows = rows.filter((a) => a.type === "ASSET")
  const totalAssets = assetRows.reduce((s, a) => s + (a.currentGbp ?? 0), 0)
  const totalLiabilities = liabilities.reduce((s, a) => s + (a.currentGbp ?? 0), 0)
  const netWorth = totalAssets - totalLiabilities

  async function handleCategoryChange(id: string, category: string) {
    const previous = rows
    setError(null)
    setRows((current) =>
      current.map((account) => (account.id === id ? { ...account, category } : account))
    )
    try {
      const res = await fetch(`/api/accounts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string; detail?: string } | null
        throw new Error(data?.detail ?? data?.error ?? "Failed to update category")
      }
    } catch (err) {
      setRows(previous)
      setError(err instanceof Error ? err.message : "Failed to update category")
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight text-text">Accounts</h1>
          {lastSnapshotDate && (
            <p className="mt-1 text-sm text-muted">
              Last updated:{" "}
              {new Date(lastSnapshotDate).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          {lastSnapshotId && (
            <Link
              href={`/snapshots/${lastSnapshotId}`}
              className="rounded-lg border border-border px-3 py-2 text-sm text-text transition-colors hover:border-accent hover:text-accent"
            >
              Edit snapshot
            </Link>
          )}
          <Link
            href={addAccountHref()}
            className="rounded-lg bg-accent px-3 py-2 text-sm text-bg-base hover:bg-accent-hover transition-colors"
          >
            Add account
          </Link>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Total Assets", value: totalAssets, color: accentColor },
          { label: "Total Liabilities", value: totalLiabilities, color: "#e07060" },
          { label: "Net Worth", value: netWorth, color: accentColor },
        ].map(({ label, value, color }) => (
          <div
            key={label}
            className="rounded-2xl border border-border bg-bg-card p-5"
          >
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              {label}
            </p>
            <p className="mt-2 text-xl font-bold whitespace-nowrap sm:text-2xl" style={{ color }}>
              {fmt(value)}
            </p>
          </div>
        ))}
      </div>

      {error && (
        <p className="rounded-lg border border-negative/40 bg-negative/10 px-3 py-2 text-sm text-negative">
          {error}
        </p>
      )}

      {/* Table */}
      {rows.length === 0 ? (
        <div className="rounded-2xl border border-border bg-bg-card p-10 text-center text-sm text-muted">
          No accounts yet.{" "}
          <Link href={addAccountHref()} className="text-accent hover:text-accent-hover">
            Add your first account
          </Link>
          .
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-bg-card">
          <table className="w-full min-w-[640px]">
            <thead>
              <tr className="border-b border-border">
                {["Account", "Category", "Native", "GBP Value", "Change", "3M change"].map((h) => (
                  <th
                    key={h}
                    className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted text-left last:text-right [&:nth-child(n+3)]:text-right"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {assetSections.map((section) => (
                <Section
                  key={section.key}
                  title={section.title}
                  accounts={section.accounts}
                  color={accentColor}
                  addCategory={section.addCategory}
                  onCategoryChange={(id, category) => void handleCategoryChange(id, category)}
                />
              ))}
              {liabilities.length > 0 && (
                <Section
                  title="Liabilities"
                  accounts={liabilities}
                  color="#e07060"
                  onCategoryChange={(id, category) => void handleCategoryChange(id, category)}
                />
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
