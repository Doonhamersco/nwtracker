"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { useDashboardPrefs } from "@/components/dashboard/useDashboardPrefs";
import { isInvestmentCategory } from "@/lib/accounts/investment";
import type { SnapshotAccountLine } from "@/lib/snapshots/display";
import { presentSnapshot, type SnapshotAccountType } from "@/lib/snapshots/display";
import type { SnapshotWorth } from "@/lib/engine/net-worth";

export interface SnapshotDetailAccount {
  id: string;
  accountId: string;
  name: string;
  category: string;
  type: SnapshotAccountType;
  valueGbp: number;
  valueNative: number;
  currencyCode: string;
  fxRateToGbp: number;
  coingeckoId?: string | null;
  carriedForward: boolean;
  netDepositGbp: number | null;
}

interface DraftAccount {
  valueNative: string;
  netDepositGbp: string;
}

function pounds(value: number): string {
  return value.toLocaleString("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: 0,
  });
}

function currencyPrefix(currencyCode: string): string {
  const code = currencyCode.toUpperCase();
  if (code === "GBP") return "£";
  if (code === "USD") return "$";
  if (code === "EUR") return "€";
  return code;
}

function inputStep(currencyCode: string, coingeckoId?: string | null): string {
  const code = currencyCode.toUpperCase();
  if (coingeckoId || code === "BTC" || code === "ETH") return "0.00001";
  return "0.01";
}

function draftsFromAccounts(accounts: SnapshotDetailAccount[]): Record<string, DraftAccount> {
  return Object.fromEntries(
    accounts.map((account) => [
      account.accountId,
      {
        valueNative: String(account.valueNative),
        netDepositGbp: account.netDepositGbp == null ? "" : String(account.netDepositGbp),
      },
    ])
  );
}

export function SnapshotDetail({
  snapshotId,
  dateLabel,
  notes,
  isPartial,
  snapshot,
  accounts,
  isLatestCommitted,
  currentPhysicalAssetsGbp,
  mode,
  assets,
  editable = true,
}: {
  snapshotId: string;
  dateLabel: string;
  notes: string;
  isPartial: boolean;
  snapshot: SnapshotWorth;
  accounts: SnapshotDetailAccount[];
  isLatestCommitted: boolean;
  currentPhysicalAssetsGbp: number;
  mode: "liquid" | "total" | null;
  assets: "hidden" | "shown" | null;
  editable?: boolean;
}) {
  const router = useRouter();
  const prefs = useDashboardPrefs();
  const hideDebt = mode === "liquid" ? true : mode === "total" ? false : prefs.hideDebt;
  const hideAssets = assets === "hidden" ? true : assets === "shown" ? false : prefs.hideAssets;
  const view = presentSnapshot({
    snapshot,
    accounts,
    isLatestCommitted,
    currentPhysicalAssetsGbp,
    hideDebt,
    hideAssets,
  });
  const assetsShown = view.lines.filter((line) => line.type === "ASSET");
  const liabilities = view.lines.filter((line) => line.type === "LIABILITY");

  const [editing, setEditing] = useState(false);
  const [draftNotes, setDraftNotes] = useState(notes);
  const [drafts, setDrafts] = useState<Record<string, DraftAccount>>(() => draftsFromAccounts(accounts));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accountsById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts]
  );

  function startEditing() {
    setDraftNotes(notes);
    setDrafts(draftsFromAccounts(accounts));
    setError(null);
    setEditing(true);
  }

  function cancelEditing() {
    setEditing(false);
    setError(null);
    setDraftNotes(notes);
    setDrafts(draftsFromAccounts(accounts));
  }

  async function saveEdits() {
    const valuations = [];
    for (const account of accounts) {
      const draft = drafts[account.accountId];
      if (!draft) continue;
      const valueNative = Number(draft.valueNative);
      if (!Number.isFinite(valueNative)) {
        setError(`Enter a valid balance for ${account.name}`);
        return;
      }
      let netDepositGbp: number | null | undefined;
      if (isInvestmentCategory(account.category)) {
        const raw = draft.netDepositGbp.trim();
        if (!raw) {
          netDepositGbp = null;
        } else {
          const parsed = Number(raw);
          if (!Number.isFinite(parsed)) {
            setError(`Enter a valid net deposit for ${account.name}`);
            return;
          }
          netDepositGbp = parsed;
        }
      }
      valuations.push({
        accountId: account.accountId,
        valueNative,
        ...(netDepositGbp !== undefined ? { netDepositGbp } : {}),
      });
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/snapshots/${snapshotId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          notes: draftNotes,
          valuations,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "Failed to save snapshot");
      }
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save snapshot");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <Link href="/dashboard" className="text-sm text-accent hover:text-accent-hover">
          ← Overview
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <h1 className="font-display text-3xl font-medium text-text">{dateLabel}</h1>
          {editable && !editing && (
            <button
              type="button"
              onClick={startEditing}
              className="rounded-lg border border-border px-3 py-2 text-sm text-text transition-colors hover:border-accent hover:text-accent"
            >
              Edit
            </button>
          )}
        </div>
        <p className="mt-2 text-[11px] font-medium uppercase tracking-[0.18em] text-muted">{view.label}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {view.totalGbp !== null && (
            <p className="font-mono text-lg text-text">{pounds(view.totalGbp)}</p>
          )}
          {isPartial && <Badge variant="neutral">Partial</Badge>}
        </div>
      </div>

      {error && (
        <p className="rounded-xl border border-negative/40 bg-negative/10 px-4 py-3 text-sm text-negative">
          {error}
        </p>
      )}

      <Card>
        <h2 className="font-display text-xl font-medium text-text">Notes</h2>
        {editing ? (
          <textarea
            value={draftNotes}
            onChange={(event) => setDraftNotes(event.target.value)}
            maxLength={1000}
            rows={3}
            className="mt-2 w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-sm text-text focus:border-accent focus:outline-none"
            aria-label="Snapshot notes"
          />
        ) : (
          <p className="mt-2 whitespace-pre-wrap text-sm text-muted">
            {notes || "No description for this snapshot."}
          </p>
        )}
      </Card>

      {editing ? (
        <Card padding="none" className="overflow-hidden">
          <h2 className="px-5 py-4 font-display text-xl font-medium text-text">Edit balances</h2>
          <ul className="divide-y divide-border">
            {accounts.map((account) => {
              const draft = drafts[account.accountId] ?? {
                valueNative: String(account.valueNative),
                netDepositGbp: account.netDepositGbp == null ? "" : String(account.netDepositGbp),
              };
              const nativeValue = Number(draft.valueNative);
              const previewGbp = Number.isFinite(nativeValue)
                ? nativeValue * account.fxRateToGbp
                : account.valueGbp;
              const isGbp = account.currencyCode.toUpperCase() === "GBP";
              const prefix = currencyPrefix(account.currencyCode);
              return (
                <li key={account.accountId} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-text">{account.name}</p>
                    <p className="text-xs text-muted">
                      {account.category}
                      {!isGbp ? ` · ${account.currencyCode.toUpperCase()}` : ""}
                    </p>
                    {!isGbp && (
                      <p className="mt-1 text-xs text-muted">
                        Snapshot rate: 1 {account.currencyCode.toUpperCase()} = £
                        {account.fxRateToGbp.toLocaleString("en-GB", {
                          maximumFractionDigits: 4,
                          minimumFractionDigits: 2,
                        })}
                      </p>
                    )}
                  </div>
                  <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
                    <label className="block w-full sm:w-44">
                      <span className="text-[11px] uppercase tracking-wide text-muted">
                        Balance ({account.currencyCode.toUpperCase()})
                      </span>
                      <div className="relative mt-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">
                          {prefix}
                        </span>
                        <input
                          type="number"
                          inputMode="decimal"
                          step={inputStep(account.currencyCode, account.coingeckoId)}
                          value={draft.valueNative}
                          aria-label={`${account.name} balance in ${account.currencyCode.toUpperCase()}`}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [account.accountId]: {
                                ...draft,
                                valueNative: event.target.value,
                              },
                            }))
                          }
                          className="min-h-11 w-full rounded-lg border border-border bg-bg-card py-2 pl-10 pr-3 text-sm font-mono text-text focus:border-accent focus:outline-none"
                        />
                      </div>
                    </label>
                    {!isGbp && (
                      <p className="text-xs text-muted">
                        ≈ {pounds(previewGbp)}
                      </p>
                    )}
                    {isInvestmentCategory(account.category) && (
                      <label className="block w-full sm:w-44">
                        <span className="text-[11px] uppercase tracking-wide text-muted">
                          Net deposit (£)
                        </span>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          value={draft.netDepositGbp}
                          placeholder="blank if none"
                          aria-label={`Net deposit for ${account.name}`}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [account.accountId]: {
                                ...draft,
                                netDepositGbp: event.target.value,
                              },
                            }))
                          }
                          className="mt-1 min-h-11 w-full rounded-lg border border-border bg-bg-card px-3 py-2 text-sm font-mono text-text focus:border-accent focus:outline-none"
                        />
                      </label>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap justify-end gap-2 border-t border-border px-5 py-4">
            <button
              type="button"
              onClick={cancelEditing}
              disabled={saving}
              className="rounded-lg border border-border px-4 py-2 text-sm text-text transition-colors hover:border-accent disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void saveEdits()}
              disabled={saving}
              className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-bg-base transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </Card>
      ) : (
        <>
          <AccountSection
            title="Accounts"
            lines={assetsShown}
            empty="No account balances on this snapshot."
            accountsById={accountsById}
          />
          {liabilities.length > 0 && (
            <AccountSection title="Liabilities" lines={liabilities} empty="" accountsById={accountsById} />
          )}
        </>
      )}
    </div>
  );
}

function AccountSection({
  title,
  lines,
  empty,
  accountsById,
}: {
  title: string;
  lines: SnapshotAccountLine[];
  empty: string;
  accountsById: Map<string, SnapshotDetailAccount>;
}) {
  return (
    <Card padding="none" className="overflow-hidden">
      <h2 className="px-5 py-4 font-display text-xl font-medium text-text">{title}</h2>
      {lines.length === 0 ? (
        empty ? <p className="px-5 pb-5 text-sm text-muted">{empty}</p> : null
      ) : (
        <ul className="divide-y divide-border">
          {lines.map((line) => {
            const account = accountsById.get(line.id);
            const nativeHint =
              account && account.currencyCode.toUpperCase() !== "GBP"
                ? `${account.valueNative.toLocaleString("en-GB", {
                    maximumFractionDigits: account.coingeckoId ? 6 : 2,
                  })} ${account.currencyCode.toUpperCase()}`
                : null;
            return (
              <li key={line.id} className="flex items-baseline justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm text-text">{line.name}</p>
                  <p className="text-xs text-muted">
                    {line.category}
                    {line.carriedForward ? " · carried forward" : ""}
                    {line.netDepositGbp != null
                      ? ` · ${line.netDepositGbp < 0 ? "withdrew" : "deposited"} ${pounds(Math.abs(line.netDepositGbp))}`
                      : ""}
                    {nativeHint ? ` · ${nativeHint}` : ""}
                  </p>
                </div>
                <p
                  className={`shrink-0 font-mono text-sm ${
                    line.signedGbp < 0 ? "text-negative" : "text-text"
                  }`}
                >
                  {pounds(line.signedGbp)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
