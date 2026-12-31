/**
 * Check-in service.
 *
 * Orchestrates the monthly check-in flow:
 *   1. buildDraft()  — pre-fill from last snapshot + fetch live rates
 *   2. commitSnapshot() — write snapshot + valuations + FX + metrics
 *   3. savePartial()  — same as commit but marks snapshot as partial
 *   4. updateSnapshot() — correct saved balances, deposits, and notes
 *
 * All write operations are wrapped in a single SQLite transaction.
 */

import { randomUUID } from "crypto";
import { eq, desc, and, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import {
  accounts,
  snapshots,
  accountValuations,
  fxRates,
  lifeMetricDefinitions,
  lifeMetricReadings,
  hevySyncLogs,
} from "@/db/schema";
import { fetchAllRatesForAccounts, type FxRateResult } from "./fx";
import { computeNetWorthFromInputs } from "@/lib/engine/net-worth";
import { netDepositForAccount } from "@/lib/accounts/investment";
import { totalPhysicalAssetsGbp } from "@/lib/services/physical-assets";
import { hevyClient } from "@/lib/hevy/client";
import { hevyValueForMetric, readingsFromHevyStats } from "@/lib/hevy/metrics";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface DraftValuation {
  accountId: string;
  accountName: string;
  accountType: "ASSET" | "LIABILITY";
  category: string;
  currencyCode: string;
  coingeckoId: string | null;
  /** Value pre-filled from last snapshot (null = new account, no history) */
  lastValueNative: number | null;
  /** Live GBP rate for this currency at draft creation time */
  currentFxRateToGbp: number;
  /** Whether the rate was fetched live or is stale/manual */
  rateSource: "frankfurter" | "coingecko" | "manual";
  /** GBP value at the live rate — shown as a preview */
  previewValueGbp: number | null;
  /** True if pre-filled from last snapshot */
  isCarriedForward: boolean;
}

export interface DraftMetricReading {
  metricId: string;
  metricName: string;
  unit: string;
  displayColor: string;
  isHevyMetric: boolean;
  lastValue: number | null;
}

export interface CheckinDraft {
  accounts: DraftValuation[];
  metrics: DraftMetricReading[];
  lastSnapshotId: string | null;
  lastSnapshotDate: string | null;
  /** Live FX rates keyed by currency code */
  liveRates: Record<string, number>;
}

export interface SubmitValuation {
  accountId: string;
  valueNative: number;
  /** If true, user confirmed value unchanged from last snapshot */
  isCarriedForward: boolean;
  /** Net cash added since the previous check-in. Negative is a withdrawal. Blank is omitted. */
  netDepositGbp?: number | null;
}

export interface SubmitMetricReading {
  metricId: string;
  value: number;
  notes?: string;
}

export interface CommitCheckinInput {
  valuations: SubmitValuation[];
  metrics: SubmitMetricReading[];
  notes?: string;
  isPartial: boolean;
  /** Snapshot date — defaults to now */
  takenAt?: string;
}

export interface CommitCheckinResult {
  snapshotId: string;
  netWorthGbp: number;
  takenAt: string;
}

// ─── Build draft ─────────────────────────────────────────────────────────────

export async function buildCheckinDraft(): Promise<CheckinDraft> {
  // Fetch all active accounts
  const activeAccounts = db
    .select()
    .from(accounts)
    .where(eq(accounts.isActive, true))
    .orderBy(accounts.sortOrder)
    .all();

  // Find most recent committed snapshot
  const [lastSnapshot] = db
    .select({ id: snapshots.id, takenAt: snapshots.takenAt })
    .from(snapshots)
    .where(eq(snapshots.isPartial, false))
    .orderBy(desc(snapshots.takenAt))
    .limit(1)
    .all();

  // Get last known valuations for each account
  const lastValuationMap = new Map<string, number>();
  if (lastSnapshot) {
    const lastValuations = db
      .select({
        accountId: accountValuations.accountId,
        valueNative: accountValuations.valueNative,
      })
      .from(accountValuations)
      .where(eq(accountValuations.snapshotId, lastSnapshot.id))
      .all();
    for (const v of lastValuations) {
      lastValuationMap.set(v.accountId, v.valueNative);
    }
  }

  // Fetch live FX rates for all active account currencies
  let rateMap: Map<string, FxRateResult>;
  try {
    rateMap = await fetchAllRatesForAccounts(
      activeAccounts.map((a) => ({
        currencyCode: a.currencyCode,
        coingeckoId: a.coingeckoId,
      }))
    );
  } catch {
    // If live fetch fails, fall back to rate = 1 with manual source so check-in still loads
    rateMap = new Map();
    rateMap.set("GBP", { fromCurrency: "GBP", toCurrency: "GBP", rate: 1, source: "manual" });
  }

  const draftAccounts: DraftValuation[] = activeAccounts.map((acc) => {
    const rateResult = rateMap.get(acc.currencyCode.toUpperCase()) ?? {
      rate: 1,
      source: "manual" as const,
    };
    const lastValueNative = lastValuationMap.get(acc.id) ?? null;
    const previewValueGbp =
      lastValueNative !== null ? lastValueNative * rateResult.rate : null;

    return {
      accountId: acc.id,
      accountName: acc.name,
      accountType: acc.type as "ASSET" | "LIABILITY",
      category: acc.category,
      currencyCode: acc.currencyCode,
      coingeckoId: acc.coingeckoId,
      lastValueNative,
      currentFxRateToGbp: rateResult.rate,
      rateSource: rateResult.source,
      previewValueGbp,
      isCarriedForward: lastValueNative !== null,
    };
  });

  // Fetch all active life metric definitions
  const metricDefs = db
    .select()
    .from(lifeMetricDefinitions)
    .orderBy(lifeMetricDefinitions.sortOrder)
    .all();

  // Get last readings for each metric
  const lastReadingMap = new Map<string, number>();
  if (lastSnapshot) {
    const lastReadings = db
      .select({
        metricId: lifeMetricReadings.metricId,
        value: lifeMetricReadings.value,
      })
      .from(lifeMetricReadings)
      .where(eq(lifeMetricReadings.snapshotId, lastSnapshot.id))
      .all();
    for (const r of lastReadings) {
      lastReadingMap.set(r.metricId, r.value);
    }
  }

  const draftMetrics: DraftMetricReading[] = metricDefs.map((m) => ({
    metricId: m.id,
    metricName: m.name,
    unit: m.unit,
    displayColor: m.displayColor,
    isHevyMetric: m.isHevyMetric,
    lastValue: lastReadingMap.get(m.id) ?? null,
  }));

  // Fetch live Hevy values to pre-fill read-only Hevy metric rows
  const hasHevyMetrics = draftMetrics.some((m) => m.isHevyMetric);
  if (hasHevyMetrics) {
    try {
      const stats = await hevyClient.getStats();
      for (const dm of draftMetrics) {
        if (!dm.isHevyMetric) continue;
        const live = hevyValueForMetric(dm.metricName, stats);
        if (live !== null) dm.lastValue = live;
      }
    } catch (err) {
      console.error("[checkin] Hevy pre-fill failed", err);
    }
  }

  const liveRates: Record<string, number> = {};
  for (const [currency, rate] of rateMap) {
    liveRates[currency] = rate.rate;
  }

  return {
    accounts: draftAccounts,
    metrics: draftMetrics,
    lastSnapshotId: lastSnapshot?.id ?? null,
    lastSnapshotDate: lastSnapshot?.takenAt ?? null,
    liveRates,
  };
}

// ─── Commit snapshot ─────────────────────────────────────────────────────────

export async function commitCheckin(
  input: CommitCheckinInput
): Promise<CommitCheckinResult> {
  // Resolve account details for FX rate lookup
  const accountRows = db
    .select({
      id: accounts.id,
      type: accounts.type,
      category: accounts.category,
      currencyCode: accounts.currencyCode,
      coingeckoId: accounts.coingeckoId,
    })
    .from(accounts)
    .all();
  const accountMap = new Map(accountRows.map((a) => [a.id, a]));

  // Fetch live rates for all submitted accounts
  const rateMap = await fetchAllRatesForAccounts(
    accountRows
      .filter((a) => input.valuations.some((v) => v.accountId === a.id))
      .map((a) => ({ currencyCode: a.currencyCode, coingeckoId: a.coingeckoId }))
  );

  // Compute GBP values
  const valuationInputs = input.valuations.map((v) => {
    const acc = accountMap.get(v.accountId);
    if (!acc) throw new Error(`Unknown account: ${v.accountId}`);
    const rate = rateMap.get(acc.currencyCode.toUpperCase())?.rate ?? 1;
    return {
      accountId: v.accountId,
      accountType: acc.type as "ASSET" | "LIABILITY",
      valueNative: v.valueNative,
      fxRateToGbp: rate,
      isCarriedForward: v.isCarriedForward,
      currencyCode: acc.currencyCode,
      netDepositGbp: netDepositForAccount(acc.category, v.netDepositGbp),
    };
  });

  const { netWorthGbp: accountNetWorthGbp } = computeNetWorthFromInputs(
    valuationInputs.map((v) => ({
      accountType: v.accountType,
      valueNative: v.valueNative,
      fxRateToGbp: v.fxRateToGbp,
    }))
  );
  const physicalAssetsGbp = totalPhysicalAssetsGbp();
  const netWorthGbp = Math.round((accountNetWorthGbp + physicalAssetsGbp) * 100) / 100;

  const snapshotId = randomUUID();
  const takenAt = input.takenAt ?? new Date().toISOString();
  const hevyMetricReadings = await fetchHevyMetricReadings();
  const hevyMetricIds = new Set(hevyMetricReadings.map((m) => m.metricId));
  const metricsToInsert = [
    ...input.metrics.filter((m) => !hevyMetricIds.has(m.metricId)),
    ...hevyMetricReadings,
  ];

  // Everything in a single transaction — all or nothing
  db.transaction((tx) => {
    // 1. Create the snapshot
    tx.insert(snapshots)
      .values({
        id: snapshotId,
        takenAt,
        notes: input.notes ?? null,
        isPartial: input.isPartial,
        netWorthGbp,
        physicalAssetsGbp,
      })
      .run();

    // 2. Insert all account valuations
    for (const v of valuationInputs) {
      tx.insert(accountValuations)
        .values({
          id: randomUUID(),
          snapshotId,
          accountId: v.accountId,
          valueNative: v.valueNative,
          valueGbp: v.valueNative * v.fxRateToGbp,
          isCarriedForward: v.isCarriedForward,
          netDepositGbp: v.netDepositGbp,
        })
        .run();
    }

    // 3. Store the FX rates used (deduplicated by currency)
    const seenCurrencies = new Set<string>();
    for (const v of valuationInputs) {
      const currency = v.currencyCode.toUpperCase();
      if (seenCurrencies.has(currency)) continue;
      seenCurrencies.add(currency);

      const rateResult = rateMap.get(currency);
      if (!rateResult) continue;

      tx.insert(fxRates)
        .values({
          id: randomUUID(),
          snapshotId,
          fromCurrency: currency,
          toCurrency: "GBP",
          rate: rateResult.rate,
          source: rateResult.source,
        })
        .run();
    }

    // 4. Insert life metric readings (Hevy values always come from the live API)
    for (const m of metricsToInsert) {
      tx.insert(lifeMetricReadings)
        .values({
          id: randomUUID(),
          snapshotId,
          metricId: m.metricId,
          value: m.value,
          notes: m.notes ?? null,
        })
        .run();
    }
  });

  // 5. Record a Hevy sync log if any submitted metrics came from Hevy
  await insertHevySyncLogIfNeeded(snapshotId, metricsToInsert);

  return { snapshotId, netWorthGbp, takenAt };
}

// ─── Hevy auto-sync ───────────────────────────────────────────────────────────

const HEVY_REPAIR_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

async function fetchHevyMetricReadings(): Promise<SubmitMetricReading[]> {
  const hevyDefs = db
    .select({ id: lifeMetricDefinitions.id, name: lifeMetricDefinitions.name })
    .from(lifeMetricDefinitions)
    .where(eq(lifeMetricDefinitions.isHevyMetric, true))
    .all();

  if (hevyDefs.length === 0) return [];

  try {
    const stats = await hevyClient.getStats();
    return readingsFromHevyStats(hevyDefs, stats);
  } catch (err) {
    console.error("[checkin] Hevy auto-sync failed", err);
    return [];
  }
}

/**
 * If the newest snapshot is recent and has no Hevy readings, pull live stats
 * and attach them. Used to repair check-ins that missed auto-sync.
 */
export async function fillMissingHevyReadingsForLatestSnapshot(): Promise<boolean> {
  const [latest] = db
    .select({ id: snapshots.id, takenAt: snapshots.takenAt })
    .from(snapshots)
    .orderBy(desc(snapshots.takenAt))
    .limit(1)
    .all();

  if (!latest) return false;

  const takenAtMs = Date.parse(latest.takenAt.includes("T") ? latest.takenAt : latest.takenAt.replace(" ", "T"));
  if (!Number.isFinite(takenAtMs) || Date.now() - takenAtMs > HEVY_REPAIR_MAX_AGE_MS) {
    return false;
  }

  const hevyDefs = db
    .select({ id: lifeMetricDefinitions.id })
    .from(lifeMetricDefinitions)
    .where(eq(lifeMetricDefinitions.isHevyMetric, true))
    .all();

  if (hevyDefs.length === 0) return false;

  const existing = db
    .select({ id: lifeMetricReadings.id })
    .from(lifeMetricReadings)
    .where(
      and(
        eq(lifeMetricReadings.snapshotId, latest.id),
        inArray(
          lifeMetricReadings.metricId,
          hevyDefs.map((d) => d.id),
        ),
      ),
    )
    .limit(1)
    .all();

  if (existing.length > 0) return false;

  const readings = await fetchHevyMetricReadings();
  if (readings.length === 0) return false;

  db.transaction((tx) => {
    for (const m of readings) {
      tx.insert(lifeMetricReadings)
        .values({
          id: randomUUID(),
          snapshotId: latest.id,
          metricId: m.metricId,
          value: m.value,
          notes: m.notes ?? null,
        })
        .run();
    }
  });

  await insertHevySyncLogIfNeeded(latest.id, readings);
  return true;
}

// ─── Hevy sync log ────────────────────────────────────────────────────────────

async function insertHevySyncLogIfNeeded(
  snapshotId: string,
  submittedMetrics: SubmitMetricReading[]
): Promise<void> {
  if (submittedMetrics.length === 0) return;

  const submittedIds = submittedMetrics.map((m) => m.metricId);
  const hevyDefs = db
    .select({ id: lifeMetricDefinitions.id, name: lifeMetricDefinitions.name })
    .from(lifeMetricDefinitions)
    .where(eq(lifeMetricDefinitions.isHevyMetric, true))
    .all()
    .filter((d) => submittedIds.includes(d.id));

  if (hevyDefs.length === 0) return;

  const workoutsDef = hevyDefs.find((d) => d.name.includes("Workout Sessions"));
  const volumeDef = hevyDefs.find((d) => d.name.includes("Training Volume"));
  const prDef = hevyDefs.find((d) => d.name.includes("Personal Records"));

  const workoutsVal = workoutsDef
    ? (submittedMetrics.find((m) => m.metricId === workoutsDef.id)?.value ?? null)
    : null;
  const volumeVal = volumeDef
    ? (submittedMetrics.find((m) => m.metricId === volumeDef.id)?.value ?? null)
    : null;
  const prVal = prDef
    ? (submittedMetrics.find((m) => m.metricId === prDef.id)?.value ?? null)
    : null;

  // Try to capture raw Hevy JSON for auditability; skip if unavailable
  let rawJson: string | null = null;
  try {
    const stats = await hevyClient.getStats();
    rawJson = JSON.stringify(stats);
  } catch {
    // No API key or network issue — log without raw data
  }

  db.insert(hevySyncLogs)
    .values({
      id: randomUUID(),
      snapshotId,
      workoutsLast30d: workoutsVal !== null ? Math.round(workoutsVal) : null,
      totalVolumeKg: volumeVal,
      personalRecordsCount: prVal !== null ? Math.round(prVal) : null,
      rawJson,
    })
    .run();
}

// ─── Snapshot history helpers ─────────────────────────────────────────────────

export interface SnapshotSummary {
  id: string;
  takenAt: string;
  netWorthGbp: number | null;
  physicalAssetsGbp: number | null;
  isPartial: boolean;
  notes: string | null;
}

export function getSnapshotHistory(limit = 120): SnapshotSummary[] {
  return db
    .select({
      id: snapshots.id,
      takenAt: snapshots.takenAt,
      netWorthGbp: snapshots.netWorthGbp,
      physicalAssetsGbp: snapshots.physicalAssetsGbp,
      isPartial: snapshots.isPartial,
      notes: snapshots.notes,
    })
    .from(snapshots)
    .orderBy(desc(snapshots.takenAt))
    .limit(limit)
    .all();
}

export function getSnapshotById(id: string) {
  const [snapshot] = db
    .select()
    .from(snapshots)
    .where(eq(snapshots.id, id))
    .all();
  if (!snapshot) return null;

  const valuations = db
    .select()
    .from(accountValuations)
    .where(eq(accountValuations.snapshotId, id))
    .all();

  const rates = db
    .select()
    .from(fxRates)
    .where(eq(fxRates.snapshotId, id))
    .all();

  const metrics = db
    .select()
    .from(lifeMetricReadings)
    .where(eq(lifeMetricReadings.snapshotId, id))
    .all();

  return { snapshot, valuations, rates, metrics };
}

export class SnapshotNotFoundError extends Error {
  constructor(id: string) {
    super(`Snapshot not found: ${id}`);
    this.name = "SnapshotNotFoundError";
  }
}

export class SnapshotUpdateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SnapshotUpdateError";
  }
}

export interface UpdateSnapshotValuationInput {
  accountId: string;
  valueNative?: number;
  netDepositGbp?: number | null;
}

export interface UpdateSnapshotInput {
  notes?: string | null;
  valuations?: UpdateSnapshotValuationInput[];
}

function storedFxRateToGbp(
  rates: Array<{ fromCurrency: string; rate: number }>,
  currencyCode: string,
  fallback?: { valueNative: number; valueGbp: number }
): number {
  const code = currencyCode.toUpperCase();
  const stored = rates.find((rate) => rate.fromCurrency.toUpperCase() === code);
  if (stored && stored.rate > 0) return stored.rate;
  if (code === "GBP") return 1;
  if (fallback && fallback.valueNative !== 0) {
    const implied = fallback.valueGbp / fallback.valueNative;
    if (implied > 0) return implied;
  }
  throw new SnapshotUpdateError(`Missing FX rate for ${code} on this snapshot`);
}

function blankNotes(notes: string | null | undefined): string | null {
  if (notes == null) return null;
  const trimmed = notes.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Correct one or more saved valuations (and optional notes) on an existing snapshot.
 * GBP values use the FX rates stored with that snapshot — never today's live rates.
 */
export function updateSnapshot(id: string, input: UpdateSnapshotInput) {
  const existing = getSnapshotById(id);
  if (!existing) throw new SnapshotNotFoundError(id);

  const patches = input.valuations ?? [];
  if (input.notes === undefined && patches.length === 0) {
    throw new SnapshotUpdateError("Provide notes or at least one valuation to update");
  }

  if (patches.length === 0) {
    db.update(snapshots)
      .set({ notes: blankNotes(input.notes) })
      .where(eq(snapshots.id, id))
      .run();
    const notesOnly = getSnapshotById(id);
    if (!notesOnly) throw new SnapshotNotFoundError(id);
    return notesOnly;
  }

  const accountRows = db.select().from(accounts).all();
  const accountMap = new Map(accountRows.map((account) => [account.id, account]));
  const valuationByAccount = new Map(
    existing.valuations.map((valuation) => [valuation.accountId, valuation])
  );

  for (const patch of patches) {
    if (!valuationByAccount.has(patch.accountId)) {
      throw new SnapshotUpdateError(`Account ${patch.accountId} is not on this snapshot`);
    }
    if (!accountMap.has(patch.accountId)) {
      throw new SnapshotUpdateError(`Unknown account: ${patch.accountId}`);
    }
  }

  const nextValuations = existing.valuations.map((valuation) => {
    const patch = patches.find((row) => row.accountId === valuation.accountId);
    const account = accountMap.get(valuation.accountId);
    if (!account) {
      throw new SnapshotUpdateError(`Unknown account: ${valuation.accountId}`);
    }
    if (!patch) return { valuation, account, changed: false };

    const valueNative =
      patch.valueNative !== undefined ? patch.valueNative : valuation.valueNative;
    const fxRateToGbp = storedFxRateToGbp(existing.rates, account.currencyCode, valuation);
    const valueGbp = valueNative * fxRateToGbp;
    const netDepositGbp =
      patch.netDepositGbp !== undefined
        ? netDepositForAccount(account.category, patch.netDepositGbp)
        : valuation.netDepositGbp;
    const valueChanged =
      patch.valueNative !== undefined && patch.valueNative !== valuation.valueNative;

    return {
      account,
      changed: true,
      valuation: {
        ...valuation,
        valueNative,
        valueGbp,
        netDepositGbp,
        isCarriedForward: valueChanged ? false : valuation.isCarriedForward,
      },
    };
  });

  const { netWorthGbp: accountNetWorthGbp } = computeNetWorthFromInputs(
    nextValuations.map(({ valuation, account }) => ({
      accountType: account.type as "ASSET" | "LIABILITY",
      valueNative: valuation.valueNative,
      fxRateToGbp: storedFxRateToGbp(existing.rates, account.currencyCode, valuation),
    }))
  );
  const physicalAssetsGbp = existing.snapshot.physicalAssetsGbp ?? 0;
  const netWorthGbp = Math.round((accountNetWorthGbp + physicalAssetsGbp) * 100) / 100;

  db.transaction((tx) => {
    for (const row of nextValuations) {
      if (!row.changed) continue;
      tx.update(accountValuations)
        .set({
          valueNative: row.valuation.valueNative,
          valueGbp: row.valuation.valueGbp,
          netDepositGbp: row.valuation.netDepositGbp,
          isCarriedForward: row.valuation.isCarriedForward,
        })
        .where(eq(accountValuations.id, row.valuation.id))
        .run();
    }

    tx.update(snapshots)
      .set({
        netWorthGbp,
        ...(input.notes !== undefined ? { notes: blankNotes(input.notes) } : {}),
      })
      .where(eq(snapshots.id, id))
      .run();
  });

  const updated = getSnapshotById(id);
  if (!updated) throw new SnapshotNotFoundError(id);
  return updated;
}

/** Alias matching the snapshot-edit API: update saved account valuations in place. */
export const updateSnapshotValuations = updateSnapshot;
