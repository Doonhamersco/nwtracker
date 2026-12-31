"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { AccountRow } from "@/components/checkin/AccountRow";
import { MetricRow } from "@/components/checkin/MetricRow";
import { partitionMetrics } from "@/lib/metrics-categories";
import {
  addAccountHref,
  groupAccountsBySection,
  type AccountSection,
} from "@/lib/accounts/categories";

interface DraftValuation {
  accountId: string;
  accountName: string;
  accountType: "ASSET" | "LIABILITY";
  category: string;
  currencyCode: string;
  coingeckoId: string | null;
  lastValueNative: number | null;
  currentFxRateToGbp: number;
  rateSource: "frankfurter" | "coingecko" | "manual";
  previewValueGbp: number | null;
  isCarriedForward: boolean;
}

interface DraftMetricReading {
  metricId: string;
  metricName: string;
  unit: string;
  displayColor: string;
  isHevyMetric: boolean;
  lastValue: number | null;
}

interface CheckinDraft {
  accounts: DraftValuation[];
  metrics: DraftMetricReading[];
  lastSnapshotId: string | null;
  lastSnapshotDate: string | null;
  liveRates: Record<string, number>;
}

interface ValuationState {
  valueNative: number;
  isCarriedForward: boolean;
  netDepositGbp: number | null;
}

interface CheckinFormClientProps {
  draft: CheckinDraft;
}

export function CheckinFormClient({ draft }: CheckinFormClientProps) {
  const router = useRouter();

  const [valuations, setValuations] = useState<Record<string, ValuationState>>(
    () => {
      const init: Record<string, ValuationState> = {};
      for (const acc of draft.accounts) {
        init[acc.accountId] = {
          valueNative: acc.lastValueNative ?? 0,
          isCarriedForward: acc.isCarriedForward,
          netDepositGbp: null,
        };
      }
      return init;
    }
  );

  const [metrics, setMetrics] = useState<Record<string, number | null>>(
    () => {
      const init: Record<string, number | null> = {};
      for (const m of draft.metrics) {
        init[m.metricId] = m.lastValue;
      }
      return init;
    }
  );

  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitResult, setSubmitResult] = useState<{
    netWorthGbp: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { assets: assetSections, liabilities: liabilityAccounts } =
    groupAccountsBySection(draft.accounts);
  const { gym: gymMetrics, finance: financeMetrics } = partitionMetrics(draft.metrics);

  function renderAccountRow(acc: DraftValuation, liability = false) {
    return (
      <AccountRow
        key={acc.accountId}
        account={acc}
        value={valuations[acc.accountId]?.valueNative ?? 0}
        netDepositGbp={liability ? null : (valuations[acc.accountId]?.netDepositGbp ?? null)}
        onChange={(val, cf) =>
          setValuations((prev) => ({
            ...prev,
            [acc.accountId]: {
              valueNative: val,
              isCarriedForward: cf,
              netDepositGbp: liability ? null : (prev[acc.accountId]?.netDepositGbp ?? null),
            },
          }))
        }
        onDepositChange={(netDepositGbp) =>
          setValuations((prev) => ({
            ...prev,
            [acc.accountId]: {
              valueNative: prev[acc.accountId]?.valueNative ?? 0,
              isCarriedForward: prev[acc.accountId]?.isCarriedForward ?? false,
              netDepositGbp: liability ? null : netDepositGbp,
            },
          }))
        }
      />
    );
  }

  async function handleSubmit(isPartial: boolean) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/checkin/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          valuations: Object.entries(valuations).map(([accountId, v]) => ({
            accountId,
            valueNative: v.valueNative,
            isCarriedForward: v.isCarriedForward,
            netDepositGbp: v.netDepositGbp,
          })),
          metrics: Object.entries(metrics)
            .filter(([, v]) => v !== null)
            .map(([metricId, value]) => ({ metricId, value: value! })),
          notes: notes || undefined,
          isPartial,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      const result = await res.json() as { netWorthGbp: number };
      setSubmitResult(result);
      setSubmitted(true);
      setTimeout(() => router.push("/dashboard"), 1500);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted && submitResult) {
    return (
      <Card className="max-w-lg mx-auto mt-12 text-center">
        <div className="flex flex-col items-center gap-4 py-4">
          <CheckCircle className="text-positive" size={48} />
          <h2 className="text-xl font-bold text-text">Snapshot saved!</h2>
          <p className="text-muted">
            Net worth:{" "}
            <span className="text-positive font-bold font-mono">
              £{submitResult.netWorthGbp.toLocaleString("en-GB", { maximumFractionDigits: 0 })}
            </span>
          </p>
          <p className="text-xs text-muted">Redirecting to dashboard…</p>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-8 pb-16">
      {assetSections.map((section) => (
        <CheckinAssetSection
          key={section.key}
          section={section}
          renderAccountRow={renderAccountRow}
        />
      ))}

      {/* Liabilities section */}
      {liabilityAccounts.length > 0 && (
        <section>
          <h2 className="text-base font-semibold text-text mb-3 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-negative" />
            Liabilities
            <span className="text-xs text-muted font-normal">
              ({liabilityAccounts.length})
            </span>
          </h2>
          <div className="space-y-2">
            {liabilityAccounts.map((acc) => renderAccountRow(acc, true))}
          </div>
        </section>
      )}

      {gymMetrics.length > 0 && (
        <section>
          <h2 className="text-base font-semibold text-text mb-3 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-accent" />
            Gym
            <span className="text-xs text-muted font-normal">
              ({gymMetrics.length})
            </span>
          </h2>
          <div className="space-y-2">
            {gymMetrics.map((m) => (
              <MetricRow
                key={m.metricId}
                metric={m}
                value={metrics[m.metricId] ?? null}
                onChange={(val) =>
                  setMetrics((prev) => ({ ...prev, [m.metricId]: val }))
                }
              />
            ))}
          </div>
        </section>
      )}

      {financeMetrics.length > 0 && (
        <section>
          <h2 className="text-base font-semibold text-text mb-3 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-positive" />
            Finance
            <span className="text-xs text-muted font-normal">
              ({financeMetrics.length})
            </span>
          </h2>
          <div className="space-y-2">
            {financeMetrics.map((m) => (
              <MetricRow
                key={m.metricId}
                metric={m}
                value={metrics[m.metricId] ?? null}
                onChange={(val) =>
                  setMetrics((prev) => ({ ...prev, [m.metricId]: val }))
                }
              />
            ))}
          </div>
        </section>
      )}

      {/* Notes */}
      <section>
        <h2 className="text-base font-semibold text-text mb-3">
          Notes{" "}
          <span className="text-xs text-muted font-normal">(optional)</span>
        </h2>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
          placeholder="Any notes about this snapshot…"
          className="w-full rounded-xl border border-border bg-bg-card text-text text-sm px-4 py-3 placeholder-muted/60 focus:outline-none focus:border-accent transition-colors resize-none"
        />
      </section>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-negative/10 border border-negative/30 px-4 py-3 text-sm text-negative">
          <AlertCircle size={16} className="flex-shrink-0" />
          {error}
        </div>
      )}

      {/* Footer buttons */}
      <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center">
        <button
          onClick={() => handleSubmit(true)}
          disabled={submitting}
          className="flex min-h-11 items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-border text-sm text-muted hover:text-text hover:border-accent/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submitting && <Loader2 size={14} className="animate-spin" />}
          Save as Partial
        </button>
        <button
          onClick={() => handleSubmit(false)}
          disabled={submitting}
          className="flex min-h-11 items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-accent text-bg-base text-sm font-medium hover:bg-accent-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submitting && <Loader2 size={14} className="animate-spin" />}
          Commit Snapshot
        </button>
      </div>
    </div>
  );
}

function CheckinAssetSection({
  section,
  renderAccountRow,
}: {
  section: AccountSection<DraftValuation>;
  renderAccountRow: (acc: DraftValuation, liability?: boolean) => ReactNode;
}) {
  return (
    <section>
      <h2 className="text-base font-semibold text-text mb-3 flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-positive" />
        {section.title}
        <span className="text-xs text-muted font-normal">
          ({section.accounts.length})
        </span>
      </h2>
      {section.accounts.length > 0 ? (
        <div className="space-y-2">
          {section.accounts.map((acc) => renderAccountRow(acc))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-bg-card px-4 py-3 text-sm text-muted">
          No {section.title} accounts yet.{" "}
          {section.addCategory && (
            <Link
              href={addAccountHref(section.addCategory)}
              className="text-accent hover:text-accent-hover"
            >
              Add a {section.title} account
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
