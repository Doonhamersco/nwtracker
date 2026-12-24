import { randomUUID } from "crypto";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { accounts, lisaAccountSettings, lisaContributions } from "@/db/schema";
import {
  LISA_ANNUAL_CAP,
  daysUntilTaxYearEnd,
  firstHomeClock,
  isLisaAccount,
  lisaBonusOnContribution,
  suggestedMonthlyLisaContribution,
  taxYearBounds,
} from "@/lib/accounts/lisa";
import { londonToday } from "@/lib/training/dates";
import type {
  CreateLisaContributionInput,
  UpdateLisaContributionInput,
  UpdateLisaSettingsInput,
} from "@/lib/validators/lisa";

export class LisaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LisaError";
  }
}

export interface LisaAccountView {
  id: string;
  name: string;
  institution: string | null;
  openedOn: string | null;
  holdUntil: string | null;
  holdNote: string | null;
  contributedThisTaxYear: number;
}

export interface LisaContributionView {
  id: string;
  accountId: string;
  accountName: string;
  date: string;
  amountGbp: number;
  bonusReceived: boolean;
  bonusGbp: number;
  notes: string | null;
}

export interface LisaTrackerPayload {
  asOfDate: string;
  taxYearLabel: string;
  taxYearStart: string;
  taxYearEnd: string;
  annualCap: number;
  contributedThisTaxYear: number;
  remainingAllowance: number;
  daysUntilDeadline: number;
  suggestedMonthly: number;
  bonusEarnedThisTaxYear: number;
  bonusReceivedThisTaxYear: number;
  totalContributed: number;
  totalBonus: number;
  accounts: LisaAccountView[];
  contributions: LisaContributionView[];
  contributedAccountIdsThisTaxYear: string[];
  multipleLisaWarning: boolean;
  firstHome: ReturnType<typeof firstHomeClock>;
  holdNotes: Array<{ accountId: string; accountName: string; holdUntil: string | null; holdNote: string | null }>;
}

function lisaAccounts() {
  return db
    .select()
    .from(accounts)
    .all()
    .filter((account) => account.isActive && isLisaAccount(account));
}

function requireLisaAccount(accountId: string) {
  const [account] = db.select().from(accounts).where(eq(accounts.id, accountId)).all();
  if (!account || !account.isActive || !isLisaAccount(account)) {
    throw new LisaError("Choose a Lifetime ISA account");
  }
  return account;
}

function settingsFor(accountId: string) {
  const [row] = db
    .select()
    .from(lisaAccountSettings)
    .where(eq(lisaAccountSettings.accountId, accountId))
    .all();
  return row ?? null;
}

export function getLisaTracker(asOfDate = londonToday(new Date())): LisaTrackerPayload {
  const bounds = taxYearBounds(asOfDate);
  const lisa = lisaAccounts();
  const lisaIds = new Set(lisa.map((account) => account.id));
  const nameById = new Map(lisa.map((account) => [account.id, account.name]));

  const contributions = db
    .select()
    .from(lisaContributions)
    .orderBy(desc(lisaContributions.date), desc(lisaContributions.createdAt))
    .all()
    .filter((row) => lisaIds.has(row.accountId));

  const thisYear = contributions.filter(
    (row) => row.date >= bounds.start && row.date <= bounds.end
  );
  const contributedThisTaxYear = thisYear.reduce((sum, row) => sum + row.amountGbp, 0);
  const remainingAllowance = Math.max(0, LISA_ANNUAL_CAP - contributedThisTaxYear);
  const bonusEarnedThisTaxYear = thisYear.reduce((sum, row) => sum + row.bonusGbp, 0);
  const bonusReceivedThisTaxYear = thisYear
    .filter((row) => row.bonusReceived)
    .reduce((sum, row) => sum + row.bonusGbp, 0);
  const contributedAccountIdsThisTaxYear = [
    ...new Set(thisYear.filter((row) => row.amountGbp > 0).map((row) => row.accountId)),
  ];

  const accountViews: LisaAccountView[] = lisa.map((account) => {
    const settings = settingsFor(account.id);
    return {
      id: account.id,
      name: account.name,
      institution: account.institution,
      openedOn: settings?.openedOn ?? null,
      holdUntil: settings?.holdUntil ?? null,
      holdNote: settings?.holdNote ?? null,
      contributedThisTaxYear: thisYear
        .filter((row) => row.accountId === account.id)
        .reduce((sum, row) => sum + row.amountGbp, 0),
    };
  });

  const openedDates = accountViews
    .map((account) => account.openedOn)
    .filter((value): value is string => Boolean(value))
    .sort();
  const earliestOpen = openedDates[0] ?? null;

  return {
    asOfDate,
    taxYearLabel: bounds.label,
    taxYearStart: bounds.start,
    taxYearEnd: bounds.end,
    annualCap: LISA_ANNUAL_CAP,
    contributedThisTaxYear,
    remainingAllowance,
    daysUntilDeadline: daysUntilTaxYearEnd(asOfDate),
    suggestedMonthly: suggestedMonthlyLisaContribution(remainingAllowance, asOfDate),
    bonusEarnedThisTaxYear,
    bonusReceivedThisTaxYear,
    totalContributed: contributions.reduce((sum, row) => sum + row.amountGbp, 0),
    totalBonus: contributions.reduce((sum, row) => sum + row.bonusGbp, 0),
    accounts: accountViews,
    contributions: contributions.map((row) => ({
      id: row.id,
      accountId: row.accountId,
      accountName: nameById.get(row.accountId) ?? "LISA",
      date: row.date,
      amountGbp: row.amountGbp,
      bonusReceived: row.bonusReceived,
      bonusGbp: row.bonusGbp,
      notes: row.notes,
    })),
    contributedAccountIdsThisTaxYear,
    multipleLisaWarning: contributedAccountIdsThisTaxYear.length > 1,
    firstHome: firstHomeClock(earliestOpen, asOfDate),
    holdNotes: accountViews
      .filter((account) => account.holdUntil || account.holdNote)
      .map((account) => ({
        accountId: account.id,
        accountName: account.name,
        holdUntil: account.holdUntil,
        holdNote: account.holdNote,
      })),
  };
}

export function updateLisaSettings(input: UpdateLisaSettingsInput): LisaTrackerPayload {
  requireLisaAccount(input.accountId);
  const existing = settingsFor(input.accountId);
  const next = {
    accountId: input.accountId,
    openedOn: input.openedOn !== undefined ? input.openedOn : (existing?.openedOn ?? null),
    holdUntil: input.holdUntil !== undefined ? input.holdUntil : (existing?.holdUntil ?? null),
    holdNote: input.holdNote !== undefined ? input.holdNote : (existing?.holdNote ?? null),
    updatedAt: new Date().toISOString().replace("T", " ").slice(0, 19),
  };
  if (existing) {
    db.update(lisaAccountSettings)
      .set(next)
      .where(eq(lisaAccountSettings.accountId, input.accountId))
      .run();
  } else {
    db.insert(lisaAccountSettings).values(next).run();
  }
  return getLisaTracker();
}

export function addLisaContribution(input: CreateLisaContributionInput): LisaTrackerPayload {
  requireLisaAccount(input.accountId);
  const tracker = getLisaTracker(input.date);
  if (input.amountGbp > tracker.remainingAllowance + 1e-9) {
    throw new LisaError(
      `This tax year's LISA allowance has £${tracker.remainingAllowance.toFixed(2)} left`
    );
  }
  const bonusGbp = lisaBonusOnContribution(input.amountGbp, tracker.bonusEarnedThisTaxYear);
  db.insert(lisaContributions)
    .values({
      id: randomUUID(),
      accountId: input.accountId,
      date: input.date,
      amountGbp: input.amountGbp,
      bonusReceived: input.bonusReceived ?? false,
      bonusGbp,
      notes: input.notes ?? null,
    })
    .run();
  return getLisaTracker();
}

export function updateLisaContribution(
  id: string,
  input: UpdateLisaContributionInput
): LisaTrackerPayload {
  const [existing] = db
    .select()
    .from(lisaContributions)
    .where(eq(lisaContributions.id, id))
    .all();
  if (!existing) throw new LisaError("Contribution not found");
  db.update(lisaContributions)
    .set({
      ...(input.bonusReceived !== undefined && { bonusReceived: input.bonusReceived }),
      ...(input.notes !== undefined && { notes: input.notes }),
    })
    .where(eq(lisaContributions.id, id))
    .run();
  return getLisaTracker();
}

export function deleteLisaContribution(id: string): LisaTrackerPayload {
  const [existing] = db
    .select()
    .from(lisaContributions)
    .where(eq(lisaContributions.id, id))
    .all();
  if (!existing) throw new LisaError("Contribution not found");
  db.delete(lisaContributions).where(eq(lisaContributions.id, id)).run();
  return getLisaTracker();
}
