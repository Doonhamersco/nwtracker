export const LISA_ANNUAL_CAP = 4_000;
export const LISA_BONUS_RATE = 0.25;
export const LISA_BONUS_CAP = 1_000;
export const LISA_PROPERTY_CAP = 450_000;
export const LISA_HOME_CLOCK_MONTHS = 12;

export function isLisaAccount(account: {
  category?: string | null;
  wrapper?: string | null;
}): boolean {
  return account.wrapper === "LISA" || account.category === "LISA";
}

/** UK tax year starting 6 April. Returns the opening calendar year. */
export function taxYearStartYear(isoDate: string): number {
  const [year, month, day] = isoDate.split("-").map(Number);
  if ((month ?? 1) > 4 || ((month ?? 1) === 4 && (day ?? 1) >= 6)) {
    return year ?? 2026;
  }
  return (year ?? 2026) - 1;
}

export function taxYearBounds(isoDate: string): {
  startYear: number;
  start: string;
  end: string;
  label: string;
} {
  const startYear = taxYearStartYear(isoDate);
  return {
    startYear,
    start: `${startYear}-04-06`,
    end: `${startYear + 1}-04-05`,
    label: `${startYear}/${String(startYear + 1).slice(2)}`,
  };
}

export function daysUntilTaxYearEnd(isoDate: string): number {
  const { end } = taxYearBounds(isoDate);
  const start = Date.parse(`${isoDate}T00:00:00Z`);
  const finish = Date.parse(`${end}T00:00:00Z`);
  return Math.max(0, Math.round((finish - start) / 86_400_000));
}

export function monthsUntilTaxYearEnd(isoDate: string): number {
  const { end } = taxYearBounds(isoDate);
  const [y1, m1] = isoDate.split("-").map(Number);
  const [y2, m2] = end.split("-").map(Number);
  const months = (y2 - y1) * 12 + (m2 - m1);
  return Math.max(1, months + 1);
}

export function suggestedMonthlyLisaContribution(
  remaining: number,
  isoDate: string
): number {
  if (remaining <= 0) return 0;
  return Math.round((remaining / monthsUntilTaxYearEnd(isoDate)) * 100) / 100;
}

export function lisaBonusOnContribution(
  amountGbp: number,
  bonusAlreadyEarned: number
): number {
  const raw = Math.max(0, amountGbp) * LISA_BONUS_RATE;
  const remainingCap = Math.max(0, LISA_BONUS_CAP - bonusAlreadyEarned);
  return Math.round(Math.min(raw, remainingCap) * 100) / 100;
}

export function addMonthsIso(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
  date.setUTCMonth(date.getUTCMonth() + months);
  return date.toISOString().slice(0, 10);
}

export function firstHomeClock(openedOn: string | null, asOfDate: string): {
  openedOn: string | null;
  eligibleOn: string | null;
  daysRemaining: number | null;
  progress: number;
  ready: boolean;
} {
  if (!openedOn) {
    return {
      openedOn: null,
      eligibleOn: null,
      daysRemaining: null,
      progress: 0,
      ready: false,
    };
  }
  const eligibleOn = addMonthsIso(openedOn, LISA_HOME_CLOCK_MONTHS);
  const start = Date.parse(`${openedOn}T00:00:00Z`);
  const end = Date.parse(`${eligibleOn}T00:00:00Z`);
  const now = Date.parse(`${asOfDate}T00:00:00Z`);
  const total = Math.max(1, end - start);
  const elapsed = Math.min(total, Math.max(0, now - start));
  const daysRemaining = Math.max(
    0,
    Math.round((end - now) / 86_400_000)
  );
  return {
    openedOn,
    eligibleOn,
    daysRemaining,
    progress: elapsed / total,
    ready: now >= end,
  };
}
