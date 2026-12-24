"use client"

import { useState } from "react"
import Link from "next/link"
import { Home, PiggyBank } from "lucide-react"
import { Card } from "@/components/ui/Card"
import { LISA_PROPERTY_CAP } from "@/lib/accounts/lisa"

interface LisaAccountView {
  id: string
  name: string
  institution: string | null
  openedOn: string | null
  holdUntil: string | null
  holdNote: string | null
  contributedThisTaxYear: number
}

interface LisaContributionView {
  id: string
  accountId: string
  accountName: string
  date: string
  amountGbp: number
  bonusReceived: boolean
  bonusGbp: number
  notes: string | null
}

export interface LisaTrackerPayload {
  taxYearLabel: string
  taxYearEnd: string
  annualCap: number
  contributedThisTaxYear: number
  remainingAllowance: number
  daysUntilDeadline: number
  suggestedMonthly: number
  bonusEarnedThisTaxYear: number
  bonusReceivedThisTaxYear: number
  totalContributed: number
  totalBonus: number
  accounts: LisaAccountView[]
  contributions: LisaContributionView[]
  multipleLisaWarning: boolean
  firstHome: {
    openedOn: string | null
    eligibleOn: string | null
    daysRemaining: number | null
    progress: number
    ready: boolean
  }
  holdNotes: Array<{
    accountId: string
    accountName: string
    holdUntil: string | null
    holdNote: string | null
  }>
}

const EMPTY_TRACKER: LisaTrackerPayload = {
  taxYearLabel: "",
  taxYearEnd: "",
  annualCap: 4000,
  contributedThisTaxYear: 0,
  remainingAllowance: 4000,
  daysUntilDeadline: 0,
  suggestedMonthly: 0,
  bonusEarnedThisTaxYear: 0,
  bonusReceivedThisTaxYear: 0,
  totalContributed: 0,
  totalBonus: 0,
  accounts: [],
  contributions: [],
  multipleLisaWarning: false,
  firstHome: {
    openedOn: null,
    eligibleOn: null,
    daysRemaining: null,
    progress: 0,
    ready: false,
  },
  holdNotes: [],
}

function gbp(value: number, decimals = 0): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)
}

const inputClass =
  "w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-sm text-text placeholder:text-muted focus:outline-none focus:border-accent transition-colors"
const labelClass = "block text-xs font-medium text-muted mb-1.5 uppercase tracking-wide"

export function LisaTracker({
  initialData,
}: {
  initialData?: LisaTrackerPayload | null
}) {
  const start = initialData ?? EMPTY_TRACKER
  const firstAccount = start.accounts[0]
  const [data, setData] = useState<LisaTrackerPayload>(start)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [accountId, setAccountId] = useState(firstAccount?.id ?? "")
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [amount, setAmount] = useState("")
  const [bonusReceived, setBonusReceived] = useState(false)
  const [openedOn, setOpenedOn] = useState(firstAccount?.openedOn ?? "")
  const [holdUntil, setHoldUntil] = useState(firstAccount?.holdUntil ?? "")
  const [holdNote, setHoldNote] = useState(firstAccount?.holdNote ?? "")
  const [settingsAccountId, setSettingsAccountId] = useState(firstAccount?.id ?? "")

  function applySettingsAccount(nextId: string, payload: LisaTrackerPayload = data) {
    const account = payload.accounts.find((row) => row.id === nextId)
    setSettingsAccountId(nextId)
    setOpenedOn(account?.openedOn ?? "")
    setHoldUntil(account?.holdUntil ?? "")
    setHoldNote(account?.holdNote ?? "")
  }

  async function logContribution(event: React.FormEvent) {
    event.preventDefault()
    if (!accountId) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch("/api/lisa/contributions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId,
          date,
          amountGbp: Number(amount),
          bonusReceived,
        }),
      })
      const payload = (await res.json()) as LisaTrackerPayload & { error?: string }
      if (!res.ok) throw new Error(payload.error ?? "Could not log contribution")
      setData(payload)
      applySettingsAccount(settingsAccountId || payload.accounts[0]?.id || "", payload)
      setAmount("")
      setBonusReceived(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log contribution")
    } finally {
      setSaving(false)
    }
  }

  async function saveSettings(event: React.FormEvent) {
    event.preventDefault()
    if (!settingsAccountId) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch("/api/lisa", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: settingsAccountId,
          openedOn: openedOn || null,
          holdUntil: holdUntil || null,
          holdNote: holdNote.trim() || null,
        }),
      })
      const payload = (await res.json()) as LisaTrackerPayload & { error?: string }
      if (!res.ok) throw new Error(payload.error ?? "Could not save LISA details")
      setData(payload)
      applySettingsAccount(settingsAccountId, payload)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save LISA details")
    } finally {
      setSaving(false)
    }
  }

  async function toggleBonus(contribution: LisaContributionView) {
    const res = await fetch(`/api/lisa/contributions/${contribution.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bonusReceived: !contribution.bonusReceived }),
    })
    if (res.ok) {
      const payload = (await res.json()) as LisaTrackerPayload
      setData(payload)
    }
  }

  if (data.accounts.length === 0) {
    return (
      <Card>
        <div className="flex items-center gap-2 text-accent">
          <PiggyBank size={18} />
          <h2 className="font-display text-xl font-medium text-text">Lifetime ISA</h2>
        </div>
        <p className="mt-2 text-sm text-muted">
          Track the £4,000 tax-year cap, the 25% bonus, and the 12-month first-home clock
          once a LISA is on the books.
        </p>
        <Link
          href="/settings?tab=accounts"
          className="mt-4 inline-flex rounded-lg bg-accent px-4 py-2 text-sm text-bg-base hover:bg-accent-hover"
        >
          Add a LISA account
        </Link>
      </Card>
    )
  }

  const usedPct = Math.min(100, (data.contributedThisTaxYear / data.annualCap) * 100)

  return (
    <Card>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-accent">
            <PiggyBank size={18} />
            <h2 className="font-display text-xl font-medium text-text">Lifetime ISA</h2>
          </div>
          <p className="mt-1 text-sm text-muted">
            Tax year {data.taxYearLabel} · {data.daysUntilDeadline} days until {data.taxYearEnd}
          </p>
        </div>
        <p className="font-mono text-sm text-text">
          {gbp(data.contributedThisTaxYear)} / {gbp(data.annualCap)}
        </p>
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-negative/40 bg-negative/10 px-3 py-2 text-sm text-negative">
          {error}
        </div>
      )}

      {data.multipleLisaWarning && (
        <div className="mt-3 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-text">
          Contributions are logged on more than one LISA this tax year. You can pay into only
          one Lifetime ISA per tax year, and the £4,000 cap is combined.
        </div>
      )}

      <div className="mt-4 h-2 overflow-hidden rounded-full bg-bg-base">
        <div className="h-full rounded-full bg-accent" style={{ width: `${usedPct}%` }} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Remaining" value={gbp(data.remainingAllowance)} />
        <Stat label="Suggested / month" value={gbp(data.suggestedMonthly, 2)} />
        <Stat label="Bonus this year" value={gbp(data.bonusEarnedThisTaxYear, 2)} />
        <Stat label="Bonus received" value={gbp(data.bonusReceivedThisTaxYear, 2)} />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-bg-base p-4">
          <div className="mb-2 flex items-center gap-2 text-muted">
            <Home size={16} />
            <p className="text-xs font-medium uppercase tracking-wide">First-home clock</p>
          </div>
          {data.firstHome.openedOn ? (
            <>
              <p className="text-sm text-text">
                {data.firstHome.ready
                  ? "12 months complete — penalty-free first-home purchase window is open."
                  : `${data.firstHome.daysRemaining} days until ${data.firstHome.eligibleOn}`}
              </p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-bg-card">
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${Math.round(data.firstHome.progress * 100)}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-muted">
                Opened {data.firstHome.openedOn}. Property cap {gbp(LISA_PROPERTY_CAP)}.
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">
              Set the LISA opening date to start the 12-month first-home clock.
            </p>
          )}
        </div>

        <div className="rounded-xl border border-border bg-bg-base p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Hold / promo notes</p>
          {data.holdNotes.length === 0 ? (
            <p className="mt-2 text-sm text-muted">
              Optional lock-in notes, such as a transfer reward date, stay here.
            </p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm text-text">
              {data.holdNotes.map((note) => (
                <li key={note.accountId}>
                  <span className="text-muted">{note.accountName}: </span>
                  {note.holdNote ?? "Hold"}
                  {note.holdUntil ? ` · until ${note.holdUntil}` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <form onSubmit={(event) => void logContribution(event)} className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-5">
        <div>
          <label className={labelClass}>Account</label>
          <select
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
            className={inputClass}
          >
            {data.accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Date</label>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Amount</label>
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            className={inputClass}
            required
          />
        </div>
        <label className="flex items-end gap-2 pb-2 text-sm text-muted">
          <input
            type="checkbox"
            checked={bonusReceived}
            onChange={(event) => setBonusReceived(event.target.checked)}
          />
          Bonus received
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-accent px-4 py-2 text-sm text-bg-base hover:bg-accent-hover disabled:opacity-50"
          >
            Log contribution
          </button>
        </div>
      </form>

      <form onSubmit={(event) => void saveSettings(event)} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div>
          <label className={labelClass}>LISA details</label>
            <select
            value={settingsAccountId}
            onChange={(event) => applySettingsAccount(event.target.value)}
            className={inputClass}
          >
            {data.accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Opened on</label>
          <input
            type="date"
            value={openedOn}
            onChange={(event) => setOpenedOn(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Hold until</label>
          <input
            type="date"
            value={holdUntil}
            onChange={(event) => setHoldUntil(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Hold note</label>
          <input
            type="text"
            value={holdNote}
            onChange={(event) => setHoldNote(event.target.value)}
            placeholder="Hold until 4 Jun 2027 for £100 Chase reward"
            className={inputClass}
          />
        </div>
        <div className="sm:col-span-4 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg border border-border px-3 py-2 text-sm text-muted hover:bg-bg-hover hover:text-text"
          >
            Save LISA details
          </button>
        </div>
      </form>

      {data.contributions.length > 0 && (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-border">
                {["Date", "Account", "Amount", "Bonus", "Received"].map((heading) => (
                  <th
                    key={heading}
                    className="py-2 text-left text-xs font-medium uppercase tracking-wide text-muted"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.contributions.slice(0, 8).map((row) => (
                <tr key={row.id}>
                  <td className="py-2 text-muted">{row.date}</td>
                  <td className="py-2 text-text">{row.accountName}</td>
                  <td className="py-2 font-mono text-text">{gbp(row.amountGbp, 2)}</td>
                  <td className="py-2 font-mono text-text">{gbp(row.bonusGbp, 2)}</td>
                  <td className="py-2">
                    <button
                      type="button"
                      onClick={() => void toggleBonus(row)}
                      className="text-xs text-accent hover:underline"
                    >
                      {row.bonusReceived ? "Received" : "Mark received"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted">
            Lifetime contributed {gbp(data.totalContributed, 2)} · bonus earned {gbp(data.totalBonus, 2)}
          </p>
        </div>
      )}
    </Card>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 font-mono text-text">{value}</p>
    </div>
  )
}
