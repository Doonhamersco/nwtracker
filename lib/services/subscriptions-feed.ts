import { createHash, randomBytes, timingSafeEqual } from "crypto";
import fs from "fs";
import path from "path";
import { eq } from "drizzle-orm";
import { db, openDatabase } from "@/db/client";
import { userSettings, USER_SETTINGS_ID } from "@/db/schema";
import { listSubscriptions, type SubscriptionRow } from "@/lib/services/subscriptions";
import { runAsUser } from "@/lib/users/context";
import {
  allowlist,
  isEmailAllowed,
  normalizeEmail,
  ownerEmail,
  userIdFromEmail,
} from "@/lib/users/identity";
import { listUserDbPaths } from "@/lib/users/migrate";
import { EMAIL_FILE, legacyDbPath, userDir } from "@/lib/users/paths";
import type { SubscriptionBillingCycle } from "@/db/schema";

const CATEGORY_LABELS: Record<string, string> = {
  entertainment: "Entertainment",
  software: "Software",
  fitness: "Fitness",
  food: "Food",
  utilities: "Utilities",
  shopping: "Shopping",
  other: "Other",
};

function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}

export type FeedCadence = "monthly" | "yearly" | "weekly" | "quarterly";

export type SubscriptionFeedItem = {
  id: string;
  name: string;
  amount: number;
  cadence: FeedCadence;
  category: string;
  nextRenewalDate: string | null;
  billingDay: number | null;
  status: "active" | "cancelled";
  cancelledAt: string | null;
};

export type SubscriptionsFeed = {
  updatedAt: string;
  currency: "GBP";
  subscriptions: SubscriptionFeedItem[];
};

function nowIsoSeconds(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

function tokensEqual(left: string, right: string): boolean {
  const a = createHash("sha256").update(left).digest();
  const b = createHash("sha256").update(right).digest();
  return timingSafeEqual(a, b);
}

export function generateFeedToken(): string {
  return randomBytes(32).toString("hex");
}

function settingsRow() {
  const [row] = db
    .select()
    .from(userSettings)
    .where(eq(userSettings.id, USER_SETTINGS_ID))
    .all();
  return row ?? null;
}

function writeToken(token: string): void {
  const existing = settingsRow();
  const updatedAt = new Date().toISOString();
  if (!existing) {
    db.insert(userSettings)
      .values({
        id: USER_SETTINGS_ID,
        subscriptionsFeedToken: token,
        updatedAt,
      })
      .run();
    return;
  }
  db.update(userSettings)
    .set({ subscriptionsFeedToken: token, updatedAt })
    .where(eq(userSettings.id, USER_SETTINGS_ID))
    .run();
}

export function getOrCreateFeedToken(): string {
  const existing = settingsRow()?.subscriptionsFeedToken;
  if (existing) return existing;
  const token = generateFeedToken();
  writeToken(token);
  return token;
}

export function regenerateFeedToken(): string {
  const token = generateFeedToken();
  writeToken(token);
  return token;
}

export function cadenceFromCycle(cycle: SubscriptionBillingCycle): FeedCadence {
  if (cycle === "yearly") return "yearly";
  return "monthly";
}

export function billingDayFromDate(date: string | null | undefined): number | null {
  if (!date) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  const day = Number(match[3]);
  if (!Number.isInteger(day) || day < 1 || day > 31) return null;
  return day;
}

export function toFeedItem(row: SubscriptionRow): SubscriptionFeedItem {
  return {
    id: row.id,
    name: row.name,
    amount: row.costGbp,
    cadence: cadenceFromCycle(row.billingCycle),
    category: categoryLabel(row.category),
    nextRenewalDate: row.nextRenewalDate,
    billingDay: billingDayFromDate(row.nextRenewalDate),
    status: row.status,
    cancelledAt: row.cancelledAt,
  };
}

export function buildSubscriptionsFeed(): SubscriptionsFeed {
  const rows = listSubscriptions().map((item) => item.subscription);
  return {
    updatedAt: nowIsoSeconds(),
    currency: "GBP",
    subscriptions: rows.map(toFeedItem),
  };
}

function emailForUserId(userId: string): string | null {
  const emailPath = path.join(userDir(userId), EMAIL_FILE);
  if (fs.existsSync(emailPath)) {
    const stored = normalizeEmail(fs.readFileSync(emailPath, "utf8"));
    if (stored && isEmailAllowed(stored)) return stored;
  }
  for (const email of allowlist()) {
    if (userIdFromEmail(email) === userId) return email;
  }
  return null;
}

function tokenFromDatabase(dbPath: string): string | null {
  if (!fs.existsSync(dbPath)) return null;
  try {
    const handle = openDatabase(dbPath);
    const [row] = handle
      .select({ token: userSettings.subscriptionsFeedToken })
      .from(userSettings)
      .where(eq(userSettings.id, USER_SETTINGS_ID))
      .all();
    return row?.token ?? null;
  } catch {
    return null;
  }
}

/**
 * Resolve which invited user owns this read-only feed token.
 * Works without a browser session by scanning each person's SQLite file.
 */
export function findEmailByFeedToken(token: string): string | null {
  if (!token) return null;

  const seen = new Set<string>();
  const candidates: Array<{ email: string; dbPath: string }> = [];

  for (const dbPath of listUserDbPaths()) {
    const userId = path.basename(path.dirname(dbPath));
    const email = emailForUserId(userId);
    if (!email || seen.has(email)) continue;
    seen.add(email);
    candidates.push({ email, dbPath });
  }

  const owner = ownerEmail();
  const legacy = legacyDbPath();
  if (owner && fs.existsSync(legacy) && !seen.has(owner)) {
    candidates.push({ email: owner, dbPath: legacy });
  }

  for (const candidate of candidates) {
    const stored = tokenFromDatabase(candidate.dbPath);
    if (stored && tokensEqual(stored, token)) return candidate.email;
  }
  return null;
}

export function feedForToken(token: string): SubscriptionsFeed | null {
  const email = findEmailByFeedToken(token);
  if (!email) return null;
  return runAsUser(email, () => buildSubscriptionsFeed());
}

export function extractFeedToken(input: {
  authorization?: string | null;
  queryToken?: string | null;
}): string {
  const query = input.queryToken?.trim() ?? "";
  if (query) return query;
  const header = input.authorization ?? "";
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
  return match?.[1] ?? "";
}
