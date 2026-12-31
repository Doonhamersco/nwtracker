/**
 * Snapshot in-place edit tests.
 * Uses an in-memory SQLite DB. FX fetches are mocked.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { resetAllTables } from "./helpers/test-db";
import { randomUUID } from "crypto";
import {
  accounts,
  snapshots,
  fxRates,
} from "@/db/schema";
import { eq } from "drizzle-orm";

vi.mock("@/db/client", async () => {
  const { createTestDb } = await import("./helpers/test-db");
  const { db, sqlite } = createTestDb();
  return { db, _sqlite: sqlite };
});

vi.mock("@/lib/services/fx", () => ({
  fetchAllRatesForAccounts: vi.fn().mockResolvedValue(
    new Map([
      ["GBP", { fromCurrency: "GBP", toCurrency: "GBP", rate: 1, source: "manual" }],
      ["USD", { fromCurrency: "USD", toCurrency: "GBP", rate: 0.8, source: "frankfurter" }],
      ["BTC", { fromCurrency: "BTC", toCurrency: "GBP", rate: 50000, source: "coingecko" }],
    ])
  ),
}));

vi.mock("@/lib/hevy/client", () => ({
  hevyClient: {
    getStats: vi.fn().mockRejectedValue(new Error("HEVY_API_KEY environment variable is not set.")),
  },
  HevyApiError: class HevyApiError extends Error {},
}));

const {
  commitCheckin,
  updateSnapshot,
  updateSnapshotValuations,
  SnapshotNotFoundError,
  SnapshotUpdateError,
} = await import("@/lib/services/checkin");
const { PATCH } = await import("@/app/api/snapshots/[id]/route");
const { createPhysicalAsset } = await import("@/lib/services/physical-assets");
const clientModule = await import("@/db/client");
const { db } = clientModule;
const sqlite = (clientModule as unknown as { _sqlite: import("better-sqlite3").Database })._sqlite;

beforeEach(() => {
  resetAllTables(sqlite);
});

function insertAccount(overrides: Partial<typeof accounts.$inferInsert> = {}) {
  const row = {
    id: randomUUID(),
    name: "Current Account",
    type: "ASSET" as const,
    category: "CASH" as const,
    currencyCode: "GBP",
    isActive: true,
    sortOrder: 0,
    ...overrides,
  };
  db.insert(accounts).values(row).run();
  return row;
}

describe("updateSnapshot", () => {
  it("updates valueNative, valueGbp, netDepositGbp, and recalculated net worth", async () => {
    const cash = insertAccount({ name: "Chase", category: "CASH" });
    const crypto = insertAccount({ name: "Crypto", category: "CRYPTO" });
    const loan = insertAccount({
      name: "Student Loan",
      type: "LIABILITY",
      category: "STUDENT_LOAN",
    });
    createPhysicalAsset({ name: "Car", category: "vehicle", valueGbp: 2000 });

    const committed = await commitCheckin({
      valuations: [
        { accountId: cash.id, valueNative: 1000, isCarriedForward: false },
        { accountId: crypto.id, valueNative: 446, isCarriedForward: true, netDepositGbp: 500 },
        { accountId: loan.id, valueNative: 300, isCarriedForward: false },
      ],
      metrics: [],
      notes: "Original",
      isPartial: false,
    });
    expect(committed.netWorthGbp).toBeCloseTo(3146);

    const updated = updateSnapshotValuations(committed.snapshotId, {
      notes: "Corrected crypto",
      valuations: [
        { accountId: crypto.id, valueNative: 560, netDepositGbp: 500 },
      ],
    });

    const cryptoRow = updated.valuations.find((row) => row.accountId === crypto.id);
    expect(cryptoRow?.valueNative).toBe(560);
    expect(cryptoRow?.valueGbp).toBeCloseTo(560);
    expect(cryptoRow?.netDepositGbp).toBe(500);
    expect(cryptoRow?.isCarriedForward).toBe(false);
    expect(updated.snapshot.notes).toBe("Corrected crypto");
    expect(updated.snapshot.netWorthGbp).toBeCloseTo(3260);
    expect(updated.snapshot.physicalAssetsGbp).toBeCloseTo(2000);

    const [saved] = db.select().from(snapshots).where(eq(snapshots.id, committed.snapshotId)).all();
    expect(saved.netWorthGbp).toBeCloseTo(3260);
  });

  it("recomputes GBP from the snapshot FX rate for a foreign-currency account", async () => {
    const usd = insertAccount({ name: "US Broker", category: "STOCKS", currencyCode: "USD" });
    const cash = insertAccount({ name: "Cash", category: "CASH" });

    const committed = await commitCheckin({
      valuations: [
        { accountId: usd.id, valueNative: 100, isCarriedForward: false, netDepositGbp: 50 },
        { accountId: cash.id, valueNative: 200, isCarriedForward: false },
      ],
      metrics: [],
      isPartial: false,
    });
    expect(committed.netWorthGbp).toBeCloseTo(280);

    const updated = updateSnapshot(committed.snapshotId, {
      valuations: [{ accountId: usd.id, valueNative: 250, netDepositGbp: 80 }],
    });

    const usdRow = updated.valuations.find((row) => row.accountId === usd.id);
    expect(usdRow?.valueNative).toBe(250);
    expect(usdRow?.valueGbp).toBeCloseTo(200);
    expect(usdRow?.netDepositGbp).toBe(80);
    expect(updated.snapshot.netWorthGbp).toBeCloseTo(400);

    const storedRate = db
      .select()
      .from(fxRates)
      .where(eq(fxRates.snapshotId, committed.snapshotId))
      .all()
      .find((rate) => rate.fromCurrency === "USD");
    expect(storedRate?.rate).toBe(0.8);
  });

  it("ignores a net deposit on a cash account and can clear an investment deposit", async () => {
    const cash = insertAccount({ name: "Cash", category: "CASH" });
    const isa = insertAccount({ name: "ISA", category: "STOCKS_SHARES_ISA" });

    const committed = await commitCheckin({
      valuations: [
        { accountId: cash.id, valueNative: 100, isCarriedForward: false, netDepositGbp: 20 },
        { accountId: isa.id, valueNative: 500, isCarriedForward: false, netDepositGbp: 40 },
      ],
      metrics: [],
      isPartial: false,
    });

    const updated = updateSnapshot(committed.snapshotId, {
      valuations: [
        { accountId: cash.id, netDepositGbp: 99 },
        { accountId: isa.id, netDepositGbp: null },
      ],
    });

    expect(updated.valuations.find((row) => row.accountId === cash.id)?.netDepositGbp).toBeNull();
    expect(updated.valuations.find((row) => row.accountId === isa.id)?.netDepositGbp).toBeNull();
    expect(updated.snapshot.netWorthGbp).toBeCloseTo(600);
  });

  it("updates notes without rewriting net worth", async () => {
    const cash = insertAccount({ name: "Cash" });
    const committed = await commitCheckin({
      valuations: [{ accountId: cash.id, valueNative: 123, isCarriedForward: false }],
      metrics: [],
      notes: "Before",
      isPartial: false,
    });

    const updated = updateSnapshot(committed.snapshotId, { notes: "After" });
    expect(updated.snapshot.notes).toBe("After");
    expect(updated.snapshot.netWorthGbp).toBeCloseTo(123);
  });

  it("throws when the snapshot does not exist", () => {
    expect(() => updateSnapshot(randomUUID(), { notes: "Nope" })).toThrow(SnapshotNotFoundError);
  });

  it("throws when an account is not on the snapshot", async () => {
    const cash = insertAccount({ name: "Cash" });
    const other = insertAccount({ name: "Other" });
    const committed = await commitCheckin({
      valuations: [{ accountId: cash.id, valueNative: 10, isCarriedForward: false }],
      metrics: [],
      isPartial: false,
    });

    expect(() =>
      updateSnapshot(committed.snapshotId, {
        valuations: [{ accountId: other.id, valueNative: 20 }],
      })
    ).toThrow(SnapshotUpdateError);
  });
});

describe("PATCH /api/snapshots/[id]", () => {
  it("returns 404 for a missing snapshot", async () => {
    const id = randomUUID();
    const res = await PATCH(
      new Request(`http://localhost/api/snapshots/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: "Missing" }),
      }),
      { params: Promise.resolve({ id }) }
    );
    expect(res.status).toBe(404);
  });

  it("returns 422 for invalid input", async () => {
    const cash = insertAccount({ name: "Cash" });
    const committed = await commitCheckin({
      valuations: [{ accountId: cash.id, valueNative: 10, isCarriedForward: false }],
      metrics: [],
      isPartial: false,
    });

    const res = await PATCH(
      new Request(`http://localhost/api/snapshots/${committed.snapshotId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ valuations: [{ accountId: "not-a-uuid", valueNative: 12 }] }),
      }),
      { params: Promise.resolve({ id: committed.snapshotId }) }
    );
    expect(res.status).toBe(422);
  });

  it("saves a corrected balance through the API", async () => {
    const crypto = insertAccount({ name: "Crypto", category: "CRYPTO" });
    const committed = await commitCheckin({
      valuations: [
        { accountId: crypto.id, valueNative: 446, isCarriedForward: false, netDepositGbp: 500 },
      ],
      metrics: [],
      isPartial: false,
    });

    const res = await PATCH(
      new Request(`http://localhost/api/snapshots/${committed.snapshotId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          valuations: [{ accountId: crypto.id, valueNative: 560, netDepositGbp: 500 }],
        }),
      }),
      { params: Promise.resolve({ id: committed.snapshotId }) }
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      snapshot: { netWorthGbp: number };
      valuations: Array<{ valueNative: number; valueGbp: number; netDepositGbp: number | null }>;
    };
    expect(body.valuations[0]?.valueNative).toBe(560);
    expect(body.valuations[0]?.valueGbp).toBeCloseTo(560);
    expect(body.valuations[0]?.netDepositGbp).toBe(500);
    expect(body.snapshot.netWorthGbp).toBeCloseTo(560);
  });
});
