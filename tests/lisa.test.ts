import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetAllTables } from "./helpers/test-db";
import {
  firstHomeClock,
  lisaBonusOnContribution,
  taxYearBounds,
} from "@/lib/accounts/lisa";

vi.mock("@/db/client", async () => {
  const { createTestDb } = await import("./helpers/test-db");
  const { db, sqlite } = createTestDb();
  return { db, _sqlite: sqlite };
});

const clientModule = await import("@/db/client");
const sqlite = (clientModule as unknown as { _sqlite: import("better-sqlite3").Database })._sqlite;

const { createAccount } = await import("@/lib/services/accounts");
const {
  addLisaContribution,
  getLisaTracker,
  updateLisaSettings,
} = await import("@/lib/services/lisa");

beforeEach(() => {
  resetAllTables(sqlite);
});

describe("LISA tax year helpers", () => {
  it("uses 6 April to 5 April", () => {
    expect(taxYearBounds("2026-04-05").label).toBe("2025/26");
    expect(taxYearBounds("2026-04-06").label).toBe("2026/27");
  });

  it("caps the 25% bonus at £1,000", () => {
    expect(lisaBonusOnContribution(4_000, 0)).toBe(1_000);
    expect(lisaBonusOnContribution(400, 900)).toBe(100);
  });

  it("opens the first-home window 12 months after opening", () => {
    const clock = firstHomeClock("2026-01-15", "2026-12-24");
    expect(clock.eligibleOn).toBe("2027-01-15");
    expect(clock.ready).toBe(false);
  });
});

describe("LISA tracker service", () => {
  it("returns an empty tracker when no LISA exists", () => {
    const tracker = getLisaTracker("2026-12-24");
    expect(tracker.accounts).toHaveLength(0);
    expect(tracker.remainingAllowance).toBe(4_000);
  });

  it("tracks combined allowance, bonus, and the one-LISA warning", () => {
    const chase = createAccount({
      name: "Chase LISA",
      type: "ASSET",
      category: "LISA",
    });
    const hl = createAccount({
      name: "HL LISA",
      type: "ASSET",
      category: "ISA",
      wrapper: "LISA",
    });
    expect(chase.wrapper).toBe("LISA");

    updateLisaSettings({
      accountId: chase.id,
      openedOn: "2026-06-01",
      holdUntil: "2027-06-04",
      holdNote: "Hold until 4 Jun 2027 for £100 Chase reward",
    });

    addLisaContribution({
      accountId: chase.id,
      date: "2026-12-01",
      amountGbp: 1_000,
    });
    const afterSecond = addLisaContribution({
      accountId: hl.id,
      date: "2026-12-10",
      amountGbp: 500,
    });

    expect(afterSecond.contributedThisTaxYear).toBe(1_500);
    expect(afterSecond.remainingAllowance).toBe(2_500);
    expect(afterSecond.bonusEarnedThisTaxYear).toBe(375);
    expect(afterSecond.multipleLisaWarning).toBe(true);
    expect(afterSecond.firstHome.openedOn).toBe("2026-06-01");
    expect(afterSecond.holdNotes[0]?.holdNote).toContain("Chase reward");
  });
});
