"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { TimeframeSelector } from "@/components/dashboard/TimeframeSelector";
import { DebtToggle } from "@/components/dashboard/DebtToggle";
import { HideAssetsToggle } from "@/components/dashboard/HideAssetsToggle";
import { HeroTotal } from "@/components/dashboard/HeroTotal";
import { NetWorthChart, type NotableEvent } from "@/components/dashboard/NetWorthChart";
import { ReturnChart } from "@/components/dashboard/ReturnChart";
import { CategoryBreakdownBar } from "@/components/dashboard/CategoryBreakdownBar";
import { AssetsTable } from "@/components/dashboard/AssetsTable";
import { NotableEventsManager } from "@/components/dashboard/NotableEventsManager";
import type { WeightReading } from "@/components/dashboard/WeightManager";
import { FitnessLink } from "@/components/dashboard/FitnessLink";
import { KpiStrip } from "@/components/dashboard/KpiStrip";
import { useCheckinDueLabel, useDashboardPrefs } from "@/components/dashboard/useDashboardPrefs";
import { Card } from "@/components/ui/Card";
import type { AccountMove, SeriesPoint } from "@/lib/dashboard-kpis";
import {
  displayedSnapshotWorth,
  findLatestCommittedSnapshot,
  formatSnapshotDayLabel,
  snapshotAsOfLastMonth,
} from "@/lib/engine/net-worth";
import { londonToday } from "@/lib/training/dates";

interface SnapshotSummary {
  id: string;
  takenAt: string;
  netWorthGbp: number | null;
  physicalAssetsGbp?: number | null;
  isPartial: boolean;
  notes: string | null;
}

interface ValuationRow {
  id: string;
  accountId: string;
  valueNative: number;
  valueGbp: number;
  isCarriedForward: boolean;
  createdAt: string;
  netDepositGbp?: number | null;
}

interface AccountRow {
  id: string;
  name: string;
  type: "ASSET" | "LIABILITY";
  category: string;
  currencyCode: string;
}

interface DashboardClientProps {
  initialSnapshots: SnapshotSummary[];
  latestValuations: ValuationRow[];
  previousValuations: ValuationRow[];
  accounts: AccountRow[];
  debtBySnapshot: Record<string, number>;
  initialEvents: NotableEvent[];
  initialWeightReadings: WeightReading[];
  series?: SeriesPoint[];
  movesByDate?: Record<string, AccountMove[]>;
  monthlySubscriptionGbp?: number;
  activeSubscriptionCount?: number;
  /** Dev preview only. The live dashboard loads this line from /api/training. */
  fitnessSummary?: string;
  /** Current physical-asset total, added to the live net worth figure. */
  physicalAssetsGbp?: number;
  physicalHoldings?: Array<{ category: string; valueGbp: number }>;
}

function computeNetWorthFromValuations(
  valuations: ValuationRow[],
  accountById: Map<string, AccountRow>,
  hideDebt: boolean
): number | null {
  if (valuations.length === 0) return null;
  let total = 0;
  let counted = false;
  for (const v of valuations) {
    const acc = accountById.get(v.accountId);
    if (!acc) continue;
    if (hideDebt && acc.type === "LIABILITY") continue;
    counted = true;
    total += acc.type === "ASSET" ? v.valueGbp : -v.valueGbp;
  }
  return counted ? total : null;
}

function hasOutstandingDebt(
  accounts: AccountRow[],
  latestValuations: ValuationRow[]
): boolean {
  const liabilityIds = new Set(
    accounts.filter((a) => a.type === "LIABILITY").map((a) => a.id)
  );
  if (liabilityIds.size === 0) return false;
  if (latestValuations.length === 0) return true;
  return latestValuations.some(
    (v) => liabilityIds.has(v.accountId) && v.valueGbp > 0
  );
}

export function DashboardClient({
  initialSnapshots,
  latestValuations,
  previousValuations,
  accounts,
  debtBySnapshot,
  initialEvents,
  initialWeightReadings,
  series = [],
  movesByDate = {},
  monthlySubscriptionGbp = 0,
  activeSubscriptionCount = 0,
  fitnessSummary,
  physicalAssetsGbp = 0,
  physicalHoldings = [],
}: DashboardClientProps) {
  const { timeframe, setTimeframe, hideDebt, setHideDebt, hideAssets, setHideAssets } =
    useDashboardPrefs();
  const [events, setEvents] = useState<NotableEvent[]>(initialEvents);

  const accountById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account])),
    [accounts]
  );

  const hasDebt = useMemo(
    () => hasOutstandingDebt(accounts, latestValuations),
    [accounts, latestValuations]
  );

  const sortedSnapshots = useMemo(
    () =>
      [...initialSnapshots].sort(
        (a, b) => new Date(b.takenAt).getTime() - new Date(a.takenAt).getTime()
      ),
    [initialSnapshots]
  );

  const latestSnapshot = sortedSnapshots[0] ?? null;
  const monthAgoSnapshot = useMemo(
    () => snapshotAsOfLastMonth(initialSnapshots, londonToday(new Date())),
    [initialSnapshots]
  );
  const latestCommittedId = useMemo(
    () => findLatestCommittedSnapshot(initialSnapshots)?.id ?? null,
    [initialSnapshots]
  );
  const lastCheckinAt =
    sortedSnapshots.find((snapshot) => !snapshot.isPartial)?.takenAt ?? null;
  const dueLabel = useCheckinDueLabel(lastCheckinAt);

  const fromValuations = computeNetWorthFromValuations(
    latestValuations,
    accountById,
    hideDebt
  );

  const heroNetWorth =
    fromValuations !== null
      ? fromValuations + (hideAssets ? 0 : physicalAssetsGbp)
      : adjustSnapshotWorth(latestSnapshot, hideDebt, hideAssets);

  const heroPrevious = adjustSnapshotWorth(monthAgoSnapshot, hideDebt, hideAssets);

  function adjustSnapshotWorth(
    snapshot: SnapshotSummary | null,
    hideDebtNow: boolean,
    hideAssetsNow: boolean
  ): number | null {
    return displayedSnapshotWorth(snapshot, {
      hideDebt: hideDebtNow,
      hideAssets: hideAssetsNow,
      debtGbp: snapshot ? (debtBySnapshot[snapshot.id] ?? 0) : 0,
      latestCommittedId,
      currentPhysicalAssetsGbp: physicalAssetsGbp,
    });
  }

  const chartSnapshots =
    hideDebt || hideAssets
      ? initialSnapshots.map((snapshot) => ({
          ...snapshot,
          netWorthGbp: adjustSnapshotWorth(snapshot, hideDebt, hideAssets),
        }))
      : initialSnapshots;

  const visibleAccounts = hideDebt
    ? accounts.filter((a) => a.type !== "LIABILITY")
    : accounts;

  const visibleLatestValuations = useMemo(
    () =>
      hideDebt
        ? latestValuations.filter(
            (valuation) => accountById.get(valuation.accountId)?.type !== "LIABILITY"
          )
        : latestValuations,
    [hideDebt, latestValuations, accountById]
  );

  const visiblePreviousValuations = useMemo(
    () =>
      hideDebt
        ? previousValuations.filter(
            (valuation) => accountById.get(valuation.accountId)?.type !== "LIABILITY"
          )
        : previousValuations,
    [hideDebt, previousValuations, accountById]
  );

  const MIX_CATEGORY: Record<string, string> = {
    vehicle: "VEHICLE",
    property: "PROPERTY",
    valuables: "VALUABLES",
    other: "OTHER_ASSET",
  };

  const accountSummaries = [
    ...visibleAccounts.map((acc) => {
      const val = visibleLatestValuations.find((v) => v.accountId === acc.id);
      return {
        category: acc.category,
        valueGbp: val?.valueGbp ?? 0,
        accountType: acc.type as "ASSET" | "LIABILITY",
      };
    }),
    ...(hideAssets
      ? []
      : physicalHoldings.map((asset) => ({
          category: MIX_CATEGORY[asset.category] ?? "OTHER_ASSET",
          valueGbp: asset.valueGbp,
          accountType: "ASSET" as const,
        }))),
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Card padding="hero">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <HeroTotal
            netWorthGbp={heroNetWorth}
            previousGbp={heroPrevious}
            sinceLabel={monthAgoSnapshot ? formatSnapshotDayLabel(monthAgoSnapshot.takenAt) : null}
            loading={false}
            label={hideDebt ? "Liquid net worth" : "Net worth"}
          />
          <div className="flex flex-col items-start gap-3 lg:items-end">
            <div className="flex flex-wrap items-center gap-2">
              <DebtToggle
                hasDebt={hasDebt}
                hideDebt={hideDebt}
                onToggle={() => setHideDebt((value) => !value)}
                compact
              />
              <HideAssetsToggle
                hideAssets={hideAssets}
                onToggle={() => setHideAssets((value) => !value)}
                compact
              />
              <TimeframeSelector value={timeframe} onChange={setTimeframe} />
            </div>
            <Link
              href="/checkin"
              className="inline-flex flex-wrap items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-bg-base transition-colors hover:bg-accent-hover"
            >
              Monthly check-in
              {dueLabel && (
                <span className="rounded-full bg-black/15 px-2 py-0.5 text-[11px] font-medium">
                  {dueLabel}
                </span>
              )}
            </Link>
          </div>
        </div>
        <div className="mt-6">
          <KpiStrip
            points={series}
            timeframe={timeframe}
            hideDebt={hideDebt}
            hideAssets={hideAssets}
            monthlySubscriptionGbp={monthlySubscriptionGbp}
            activeSubscriptionCount={activeSubscriptionCount}
            sinceLastMonth={
              heroNetWorth !== null && heroPrevious !== null && monthAgoSnapshot
                ? {
                    delta: heroNetWorth - heroPrevious,
                    percent:
                      heroPrevious !== 0
                        ? ((heroNetWorth - heroPrevious) / Math.abs(heroPrevious)) * 100
                        : null,
                    sinceLabel: formatSnapshotDayLabel(monthAgoSnapshot.takenAt),
                  }
                : null
            }
          />
        </div>
        <div className="mt-8">
          <NetWorthChart
            snapshots={chartSnapshots}
            timeframe={timeframe}
            loading={false}
            events={events}
            weightReadings={initialWeightReadings}
            movesByDate={movesByDate}
            hideDebt={hideDebt}
            hideAssets={hideAssets}
            variant="hero"
          />
        </div>
      </Card>

      <ReturnChart
        snapshots={chartSnapshots.map((snapshot) => ({
          snapshotId: snapshot.id,
          takenAt: snapshot.takenAt,
          netWorthGbp: snapshot.netWorthGbp,
          isPartial: snapshot.isPartial,
        }))}
      />

      <FitnessLink summary={fitnessSummary} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="flex flex-col">
          <h2 className="mb-5 font-display text-xl font-medium text-text">Asset mix</h2>
          <CategoryBreakdownBar accounts={accountSummaries} />
        </Card>

        <Card className="flex flex-col">
          <h2 className="mb-5 font-display text-xl font-medium text-text">Life events</h2>
          <NotableEventsManager events={events} onEventsChange={setEvents} />
        </Card>
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 sm:px-6">
          <div className="flex items-baseline gap-2">
            <h2 className="font-display text-xl font-medium text-text">Accounts</h2>
            <span className="text-xs text-muted">Top 5</span>
          </div>
          <div className="flex items-center gap-3">
            {latestCommittedId && (
              <Link
                href={`/snapshots/${latestCommittedId}`}
                className="text-sm text-accent hover:text-accent-hover"
              >
                Edit snapshot
              </Link>
            )}
            <Link href="/assets" className="text-sm text-accent hover:text-accent-hover">
              View all →
            </Link>
          </div>
        </div>
        <AssetsTable
          valuations={visibleLatestValuations}
          accounts={visibleAccounts}
          previousValuations={visiblePreviousValuations}
          limit={5}
        />
      </Card>

      <p className="flex items-center justify-center gap-1.5 pt-2 text-xs text-placeholder">
        <Lock size={11} />
        Stored on your nwTracker server
      </p>
    </div>
  );
}
