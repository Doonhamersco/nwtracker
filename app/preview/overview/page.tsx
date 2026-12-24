import { notFound } from "next/navigation";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { PreviewFrame } from "@/app/preview/PreviewFrame";
import { buildDashboardSeries } from "@/lib/dashboard-kpis";
import { withCurrentPhysicalAssets } from "@/lib/engine/net-worth";
import { previewTrainingConnected } from "@/lib/strava/preview";
import { fitnessSummaryLine } from "@/lib/training/summary";

export const dynamic = "force-dynamic";

const accounts = [
  { id: "isa", name: "Stocks & shares ISA", type: "ASSET" as const, category: "ISA", currencyCode: "GBP" },
  { id: "sipp", name: "SIPP", type: "ASSET" as const, category: "PENSION", currencyCode: "GBP" },
  { id: "cash", name: "Current account", type: "ASSET" as const, category: "CASH", currencyCode: "GBP" },
];

function valuation(id: string, accountId: string, value: number) {
  return {
    id,
    accountId,
    valueNative: value,
    valueGbp: value,
    isCarriedForward: false,
    createdAt: "2026-10-01T09:00:00.000Z",
  };
}

export default function OverviewPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  const accountSnapshots = [
    { id: "s2024-01", takenAt: "2024-01-27T12:00:00.000Z", netWorthGbp: 91000, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s2024-04", takenAt: "2024-04-27T12:00:00.000Z", netWorthGbp: 98000, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s2024-07", takenAt: "2024-07-27T12:00:00.000Z", netWorthGbp: 106000, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s2024-10", takenAt: "2024-10-27T12:00:00.000Z", netWorthGbp: 101000, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s2024-12", takenAt: "2024-12-27T12:00:00.000Z", netWorthGbp: 108000, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s2025-03", takenAt: "2025-03-27T12:00:00.000Z", netWorthGbp: 114000, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s2025-06", takenAt: "2025-06-27T12:00:00.000Z", netWorthGbp: 109000, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s2025-09", takenAt: "2025-09-27T12:00:00.000Z", netWorthGbp: 118000, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s2025-12", takenAt: "2025-12-27T12:00:00.000Z", netWorthGbp: 124000, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s1", takenAt: "2026-05-01T09:00:00.000Z", netWorthGbp: 128000, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s2", takenAt: "2026-06-01T09:00:00.000Z", netWorthGbp: 121000, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s3", takenAt: "2026-07-01T09:00:00.000Z", netWorthGbp: 114500, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s4", takenAt: "2026-08-01T09:00:00.000Z", netWorthGbp: 117200, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s5", takenAt: "2026-09-01T09:00:00.000Z", netWorthGbp: 110400, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s7", takenAt: "2026-09-27T12:00:00.000Z", netWorthGbp: 112000, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s6", takenAt: "2026-10-01T09:00:00.000Z", netWorthGbp: 113800, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s8", takenAt: "2026-10-28T12:00:00.000Z", netWorthGbp: 116400, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s9", takenAt: "2026-11-27T12:00:00.000Z", netWorthGbp: 120000, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s10", takenAt: "2026-12-06T12:00:00.000Z", netWorthGbp: 118400, physicalAssetsGbp: 0, isPartial: false, notes: null },
    { id: "s11", takenAt: "2026-12-20T12:00:00.000Z", netWorthGbp: 116200, physicalAssetsGbp: 0, isPartial: false, notes: null },
  ];
  const physicalAssetsGbp = 12500;
  const snapshots = withCurrentPhysicalAssets(accountSnapshots, physicalAssetsGbp);

  const seriesInput = accountSnapshots.flatMap((snapshot) => {
    const scale = snapshot.netWorthGbp / 113800;
    return [
      { snapshotId: snapshot.id, accountId: "isa", valueGbp: Math.round(42000 * scale) },
      { snapshotId: snapshot.id, accountId: "sipp", valueGbp: Math.round(61000 * scale) },
      { snapshotId: snapshot.id, accountId: "cash", valueGbp: Math.round(10800 * scale) },
    ];
  });
  const { points, movesByDate } = buildDashboardSeries({
    snapshots,
    valuations: seriesInput,
    accounts,
    currentPhysicalAssetsGbp: physicalAssetsGbp,
  });

  return (
    <PreviewFrame note="Sample data for layout review. Cardio and weight live on Fitness.">
      <DashboardClient
        initialSnapshots={snapshots}
        latestValuations={[
          valuation("v1", "isa", 40600),
          valuation("v2", "sipp", 59000),
          valuation("v3", "cash", 16600),
        ]}
        previousValuations={[
          valuation("p1", "isa", 41400),
          valuation("p2", "sipp", 60100),
          valuation("p3", "cash", 16900),
        ]}
        accounts={accounts}
        debtBySnapshot={{}}
        initialEvents={[
          { id: "e1", date: "2026-08-01", emoji: "🏠", label: "Moved house" },
        ]}
        initialWeightReadings={[
          { id: "wt-1", date: "2026-08-01", weightKg: 82.8, snapshotId: "s4" },
          { id: "wt-2", date: "2026-09-01", weightKg: 82.1, snapshotId: "s5" },
          { id: "wt-3", date: "2026-10-01", weightKg: 81.6, snapshotId: "s6" },
          { id: "wt-4", date: "2026-12-20", weightKg: 81.2, snapshotId: "s11" },
        ]}
        series={points}
        movesByDate={movesByDate}
        monthlySubscriptionGbp={86}
        activeSubscriptionCount={4}
        fitnessSummary={fitnessSummaryLine(previewTrainingConnected())}
        physicalAssetsGbp={physicalAssetsGbp}
        physicalHoldings={[{ category: "vehicle", valueGbp: physicalAssetsGbp }]}
      />
    </PreviewFrame>
  );
}
