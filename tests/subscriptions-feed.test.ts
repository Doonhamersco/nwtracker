import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeAllDatabases } from "@/db/client";
import { createSubscription, updateSubscription } from "@/lib/services/subscriptions";
import {
  billingDayFromDate,
  buildSubscriptionsFeed,
  cadenceFromCycle,
  extractFeedToken,
  feedForToken,
  getOrCreateFeedToken,
  regenerateFeedToken,
  toFeedItem,
} from "@/lib/services/subscriptions-feed";
import { feedCorsHeaders, isAllowedFeedOrigin } from "@/lib/auth/feed-cors";
import { runAsUser } from "@/lib/users/context";

const OWNER = "owner@example.com";
const DAD = "dad@example.com";

let tmp = "";
const previous = {
  DATA_DIR: process.env.DATA_DIR,
  DB_PATH: process.env.DB_PATH,
  ALLOWED_EMAIL: process.env.ALLOWED_EMAIL,
  ALLOWED_EMAILS: process.env.ALLOWED_EMAILS,
};

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nw-feed-"));
  process.env.DATA_DIR = tmp;
  process.env.DB_PATH = path.join(tmp, "nwtracker.db");
  delete process.env.ALLOWED_EMAIL;
  process.env.ALLOWED_EMAILS = `${OWNER},${DAD}`;
});

afterEach(() => {
  closeAllDatabases();
  fs.rmSync(tmp, { recursive: true, force: true });
  restore("DATA_DIR", previous.DATA_DIR);
  restore("DB_PATH", previous.DB_PATH);
  restore("ALLOWED_EMAIL", previous.ALLOWED_EMAIL);
  restore("ALLOWED_EMAILS", previous.ALLOWED_EMAILS);
});

function restore(name: string, value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

describe("feed mapping", () => {
  it("normalises cadence and billing day", () => {
    expect(cadenceFromCycle("monthly")).toBe("monthly");
    expect(cadenceFromCycle("yearly")).toBe("yearly");
    expect(billingDayFromDate("2026-12-28")).toBe(28);
    expect(billingDayFromDate(null)).toBeNull();
  });

  it("reads a bearer token or query token", () => {
    expect(extractFeedToken({ queryToken: "abc" })).toBe("abc");
    expect(extractFeedToken({ authorization: "Bearer xyz" })).toBe("xyz");
    expect(extractFeedToken({})).toBe("");
  });
});

describe("CORS", () => {
  it("allows the subscriptions app and localhost", () => {
    expect(isAllowedFeedOrigin("https://subscriptions-calendar-226c.apps.grok.bot")).toBe(true);
    expect(isAllowedFeedOrigin("http://localhost:3000")).toBe(true);
    expect(isAllowedFeedOrigin("http://127.0.0.1:5173")).toBe(true);
    expect(isAllowedFeedOrigin("https://evil.example")).toBe(false);
  });

  it("echoes an allowed origin", () => {
    const headers = feedCorsHeaders("https://subscriptions-calendar-226c.apps.grok.bot") as Record<
      string,
      string
    >;
    expect(headers["Access-Control-Allow-Origin"]).toBe(
      "https://subscriptions-calendar-226c.apps.grok.bot"
    );
    expect(headers["Access-Control-Allow-Methods"]).toContain("GET");
  });
});

describe("per-user feed", () => {
  it("returns active and cancelled subscriptions for the token owner only", () => {
    const ownerToken = runAsUser(OWNER, () => {
      createSubscription({
        name: "Dundee Bills",
        costGbp: 420,
        billingCycle: "monthly",
        nextRenewalDate: "2026-12-28",
        category: "utilities",
      });
      const grok = createSubscription({
        name: "Grokbot",
        costGbp: 26,
        billingCycle: "monthly",
        nextRenewalDate: "2026-12-24",
        category: "software",
      });
      updateSubscription(grok.id, { status: "cancelled", cancelledAt: "2026-12-20" });
      return getOrCreateFeedToken();
    });

    const dadToken = runAsUser(DAD, () => {
      createSubscription({
        name: "Dad Gym",
        costGbp: 30,
        billingCycle: "yearly",
        nextRenewalDate: "2027-01-15",
        category: "fitness",
      });
      return getOrCreateFeedToken();
    });

    expect(ownerToken).not.toBe(dadToken);

    const ownerFeed = feedForToken(ownerToken);
    expect(ownerFeed?.currency).toBe("GBP");
    expect(ownerFeed?.subscriptions.map((row) => row.name).sort()).toEqual([
      "Dundee Bills",
      "Grokbot",
    ]);
    const bills = ownerFeed?.subscriptions.find((row) => row.name === "Dundee Bills");
    expect(bills).toMatchObject({
      amount: 420,
      cadence: "monthly",
      category: "Utilities",
      nextRenewalDate: "2026-12-28",
      billingDay: 28,
      status: "active",
      cancelledAt: null,
    });
    const grok = ownerFeed?.subscriptions.find((row) => row.name === "Grokbot");
    expect(grok?.status).toBe("cancelled");
    expect(grok?.cancelledAt).toBe("2026-12-20");

    const dadFeed = feedForToken(dadToken);
    expect(dadFeed?.subscriptions).toHaveLength(1);
    expect(dadFeed?.subscriptions[0]).toMatchObject({
      name: "Dad Gym",
      cadence: "yearly",
      billingDay: 15,
      category: "Fitness",
    });

    expect(feedForToken("not-a-real-token")).toBeNull();
  });

  it("regenerating a token invalidates the previous URL", () => {
    const first = runAsUser(OWNER, () => getOrCreateFeedToken());
    const second = runAsUser(OWNER, () => regenerateFeedToken());
    expect(second).not.toBe(first);
    expect(feedForToken(first)).toBeNull();
    expect(feedForToken(second)?.subscriptions).toEqual([]);
  });

  it("maps a stored row onto the feed shape", () => {
    const row = runAsUser(OWNER, () =>
      createSubscription({
        name: "Netflix",
        costGbp: 15.99,
        billingCycle: "monthly",
        nextRenewalDate: "2026-09-01",
        category: "entertainment",
      })
    );
    expect(toFeedItem(row)).toMatchObject({
      id: row.id,
      name: "Netflix",
      amount: 15.99,
      cadence: "monthly",
      category: "Entertainment",
      billingDay: 1,
      status: "active",
    });
    const feed = runAsUser(OWNER, () => buildSubscriptionsFeed());
    expect(feed.updatedAt).toMatch(/Z$/);
  });
});
