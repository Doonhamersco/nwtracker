/**
 * Police Scotland constable pay and take-home, matching PNBS Circular 2026/01
 * Annex A and the 2026/27 Scottish tax / NI / SPPA / Plan 4 formulas.
 */

export const SCALE_2026: readonly number[] = [
  34_001, // 0 on commencing service
  36_995, // 1 after 1 year
  39_988,
  42_377,
  43_683,
  45_064,
  46_321,
  47_440,
  48_940,
  51_842,
  52_873,
  54_597, // 11 max
];

export const MAX_PAY_POINT = SCALE_2026.length - 1;
export const DEFAULT_PAY_AWARD_RATE = 0.035;
export const DEFAULT_INCREMENT_START = "2026-09-01";
export const FIRST_PAY_AWARD_YEAR = 2027;
export const SPPA_PENSION_RATE = 0.137;
export const DEFAULT_MONTHLY_POST_TAX = 50;

const PERSONAL_ALLOWANCE = 12_570;
const TAPER_START = 100_000;

/** Scottish 2026/27 bands: upTo is the top of the band including the personal allowance. */
const SCOT_BANDS: Array<{ label: string; rate: number; upTo: number | null }> = [
  { label: "Starter rate", rate: 0.19, upTo: 16_537 },
  { label: "Basic rate", rate: 0.2, upTo: 29_526 },
  { label: "Intermediate rate", rate: 0.21, upTo: 43_662 },
  { label: "Higher rate", rate: 0.42, upTo: 75_000 },
  { label: "Advanced rate", rate: 0.45, upTo: 125_140 },
  { label: "Top rate", rate: 0.48, upTo: null },
];

const NI_PT = 12_570;
const NI_UEL = 50_270;
const NI_MAIN = 0.08;
const NI_UPPER = 0.02;

export const PLAN4_THRESHOLD = 33_795;
export const PLAN4_RATE = 0.09;

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function money(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function nearestPound(value: number): number {
  return Math.round(value);
}

export function scaleAfterAwards(
  nAwards: number,
  awardRate: number = DEFAULT_PAY_AWARD_RATE,
  baseScale: readonly number[] = SCALE_2026
): number[] {
  let points = baseScale.map((point) => point);
  const awards = Math.max(0, Math.floor(nAwards));
  for (let i = 0; i < awards; i++) {
    points = points.map((point) => nearestPound(point * (1 + awardRate)));
  }
  return points;
}

function bandLimit(upTo: number | null, personalAllowance: number): number | null {
  if (upTo === null) return null;
  if (upTo >= TAPER_START + 2 * PERSONAL_ALLOWANCE) return upTo;
  return upTo - personalAllowance;
}

export function scottishIncomeTax2026(income: number): number {
  let allowance = PERSONAL_ALLOWANCE;
  if (income > TAPER_START) {
    const reduction = Math.floor((income - TAPER_START) / 2);
    allowance = Math.max(0, PERSONAL_ALLOWANCE - reduction);
  }
  const taxable = Math.max(0, income - allowance);
  let total = 0;
  let remaining = taxable;
  let used = 0;
  for (const band of SCOT_BANDS) {
    const ceiling = bandLimit(band.upTo, PERSONAL_ALLOWANCE);
    const width = ceiling === null ? Number.POSITIVE_INFINITY : Math.max(0, ceiling - used);
    const slice = Math.min(remaining, width);
    total += slice * band.rate;
    remaining -= slice;
    used = ceiling === null ? Number.POSITIVE_INFINITY : used + width;
    if (remaining <= 0) break;
  }
  const half = 0.5 * Math.max(0, income);
  return total > half ? half : total;
}

export function employeeNi2026(gross: number): number {
  if (gross <= NI_PT) return 0;
  return (Math.min(gross, NI_UEL) - NI_PT) * NI_MAIN + Math.max(0, gross - NI_UEL) * NI_UPPER;
}

export function studentLoanPlan4(gross: number): number {
  return Math.max(0, gross - PLAN4_THRESHOLD) * PLAN4_RATE;
}

export interface TakeHomeBreakdown {
  annualSalary: number;
  pension: number;
  tax: number;
  ni: number;
  studentLoan: number;
  netAnnual: number;
  grossMonthly: number;
  taxMonthly: number;
  niMonthly: number;
  pensionMonthly: number;
  slMonthly: number;
  siteTakeHome: number;
  takeHomeAfterDeduction: number;
}

export function calculateTakeHome(
  annualSalary: number,
  options: {
    pensionRate?: number;
    studentLoan?: boolean;
    monthlyPostTaxDeduction?: number;
    sippAnnual?: number;
  } = {}
): TakeHomeBreakdown {
  const pensionRate = options.pensionRate ?? SPPA_PENSION_RATE;
  const studentLoan = options.studentLoan ?? true;
  const monthlyPostTaxDeduction = options.monthlyPostTaxDeduction ?? DEFAULT_MONTHLY_POST_TAX;
  const sippAnnual = options.sippAnnual ?? 0;
  const pension = annualSalary * pensionRate;
  const tax = scottishIncomeTax2026(annualSalary - pension - sippAnnual);
  const ni = employeeNi2026(annualSalary);
  const sl = studentLoan ? studentLoanPlan4(annualSalary) : 0;
  const net = annualSalary - pension - sippAnnual - tax - ni - sl;
  const siteTakeHome = money(net / 12);
  return {
    annualSalary,
    pension,
    tax,
    ni,
    studentLoan: sl,
    netAnnual: net,
    grossMonthly: money(annualSalary / 12),
    taxMonthly: money(tax / 12),
    niMonthly: money(ni / 12),
    pensionMonthly: money(pension / 12),
    slMonthly: money(sl / 12),
    siteTakeHome,
    takeHomeAfterDeduction: money(siteTakeHome - monthlyPostTaxDeduction),
  };
}

function parseYearMonth(iso: string): { year: number; month: number } {
  const [year, month] = iso.split("-").map(Number);
  return { year: year ?? 2026, month: month ?? 1 };
}

export function payPointFor(
  year: number,
  month: number,
  incrementStart: string = DEFAULT_INCREMENT_START
): number {
  const start = parseYearMonth(incrementStart);
  if (year < start.year || (year === start.year && month < start.month)) return 0;
  let years = year - start.year;
  if (month < start.month) years -= 1;
  return Math.min(Math.max(years, 0), MAX_PAY_POINT);
}

export function awardsFor(
  year: number,
  month: number,
  firstAwardYear: number = FIRST_PAY_AWARD_YEAR
): number {
  if (year < firstAwardYear || (year === firstAwardYear && month < 4)) return 0;
  let n = year - (firstAwardYear - 1);
  if (month < 4) n -= 1;
  return Math.max(0, n);
}

export function salaryForMonth(
  year: number,
  month: number,
  options: {
    incrementStart?: string;
    payAwardRate?: number;
    payScale?: readonly number[];
  } = {}
): { point: number; awards: number; salary: number } {
  const point = payPointFor(year, month, options.incrementStart);
  const awards = awardsFor(year, month);
  const scale = scaleAfterAwards(
    awards,
    options.payAwardRate ?? DEFAULT_PAY_AWARD_RATE,
    options.payScale ?? SCALE_2026
  );
  return { point, awards, salary: scale[Math.min(point, scale.length - 1)] ?? 0 };
}

export interface ForecastMonth {
  year: number;
  month: number;
  label: string;
  payPoint: number;
  awards: number;
  annualSalary: number;
  breakdown: TakeHomeBreakdown;
}

export interface ForecastPeriod {
  startLabel: string;
  endLabel: string;
  months: number;
  payPoint: number;
  awards: number;
  annualSalary: number;
  grossMonthly: number;
  siteTakeHome: number;
  takeHomeAfterDeduction: number;
}

export interface YearTotal {
  year: number;
  months: number;
  gross: number;
  siteTakeHome: number;
  takeHomeAfterDeduction: number;
  studentLoan: number;
}

export interface StepUp {
  label: string;
  year: number;
  month: number;
  kind: "award" | "increment";
  annualSalary: number;
  takeHomeAfterDeduction: number;
}

export interface TakeHomeForecast {
  current: ForecastMonth;
  nextStepUps: StepUp[];
  months: ForecastMonth[];
  periods: ForecastPeriod[];
  calendarYears: YearTotal[];
}

export interface ForecastAssumptions {
  incrementStart: string;
  payAwardRate: number;
  pensionRate: number;
  studentLoan: boolean;
  monthlyPostTaxDeduction: number;
  payScale?: readonly number[];
}

function monthLabel(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

function addMonth(year: number, month: number): { year: number; month: number } {
  return month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
}

export function forecastTakeHome(
  asOfDate: string,
  assumptions: ForecastAssumptions,
  horizonMonths = 132
): TakeHomeForecast {
  const asOf = parseYearMonth(asOfDate);
  const months: ForecastMonth[] = [];
  let year = asOf.year;
  let month = asOf.month;

  for (let i = 0; i < horizonMonths; i++) {
    const { point, awards, salary } = salaryForMonth(year, month, {
      incrementStart: assumptions.incrementStart,
      payAwardRate: assumptions.payAwardRate,
      payScale: assumptions.payScale,
    });
    months.push({
      year,
      month,
      label: monthLabel(year, month),
      payPoint: point,
      awards,
      annualSalary: salary,
      breakdown: calculateTakeHome(salary, {
        pensionRate: assumptions.pensionRate,
        studentLoan: assumptions.studentLoan,
        monthlyPostTaxDeduction: assumptions.monthlyPostTaxDeduction,
      }),
    });
    ({ year, month } = addMonth(year, month));
  }

  const current = months[0];
  const nextStepUps: StepUp[] = [];
  for (let i = 1; i < months.length && nextStepUps.length < 4; i++) {
    const prev = months[i - 1];
    const row = months[i];
    if (row.annualSalary === prev.annualSalary) continue;
    const kind: StepUp["kind"] = row.awards > prev.awards ? "award" : "increment";
    nextStepUps.push({
      label: row.label,
      year: row.year,
      month: row.month,
      kind,
      annualSalary: row.annualSalary,
      takeHomeAfterDeduction: row.breakdown.takeHomeAfterDeduction,
    });
  }

  const periods: ForecastPeriod[] = [];
  let group: ForecastPeriod | null = null;
  for (const row of months) {
    if (
      group &&
      group.annualSalary === row.annualSalary &&
      group.payPoint === row.payPoint &&
      group.awards === row.awards
    ) {
      group.endLabel = row.label;
      group.months += 1;
    } else {
      if (group) periods.push(group);
      group = {
        startLabel: row.label,
        endLabel: row.label,
        months: 1,
        payPoint: row.payPoint,
        awards: row.awards,
        annualSalary: row.annualSalary,
        grossMonthly: row.breakdown.grossMonthly,
        siteTakeHome: row.breakdown.siteTakeHome,
        takeHomeAfterDeduction: row.breakdown.takeHomeAfterDeduction,
      };
    }
  }
  if (group) periods.push(group);

  const yearMap = new Map<number, YearTotal>();
  for (const row of months) {
    const existing = yearMap.get(row.year) ?? {
      year: row.year,
      months: 0,
      gross: 0,
      siteTakeHome: 0,
      takeHomeAfterDeduction: 0,
      studentLoan: 0,
    };
    existing.months += 1;
    existing.gross = money(existing.gross + row.breakdown.grossMonthly);
    existing.siteTakeHome = money(existing.siteTakeHome + row.breakdown.siteTakeHome);
    existing.takeHomeAfterDeduction = money(
      existing.takeHomeAfterDeduction + row.breakdown.takeHomeAfterDeduction
    );
    existing.studentLoan = money(existing.studentLoan + row.breakdown.slMonthly);
    yearMap.set(row.year, existing);
  }

  return {
    current,
    nextStepUps,
    months,
    periods,
    calendarYears: [...yearMap.values()],
  };
}

export function isLegacyDefaultPayScale(scale: number[]): boolean {
  if (scale.length !== 10) return false;
  const legacy = Array.from({ length: 10 }, (_, i) =>
    Math.round(34_000 + (55_000 - 34_000) * (i / 9))
  );
  return scale.every((value, index) => value === legacy[index]);
}
