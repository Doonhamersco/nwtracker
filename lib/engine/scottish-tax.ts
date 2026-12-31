/**
 * Scottish income tax + employee NI for plan cashflow.
 * Uses the verified 2026/27 bands (S1257L). Police pension and optional SIPP
 * contributions reduce taxable pay. NI is charged on gross.
 */

import {
  calculateTakeHome,
  employeeNi2026,
  scottishIncomeTax2026,
} from "@/lib/engine/police-pay";

/** `incomeAfterPension` is pay after police/SIPP contributions, before the personal allowance. */
export function scottishIncomeTax(incomeAfterPension: number): number {
  return scottishIncomeTax2026(incomeAfterPension);
}

export function employeeNI(grossPay: number): number {
  return employeeNi2026(grossPay);
}

export function monthlyTakeHome(input: {
  grossAnnual: number;
  policeContributionRate: number;
  sippAnnual: number;
  higherRateThreshold: number;
  studentLoan?: boolean;
  monthlyPostTaxDeduction?: number;
}): number {
  return calculateTakeHome(input.grossAnnual, {
    pensionRate: input.policeContributionRate,
    studentLoan: input.studentLoan ?? false,
    monthlyPostTaxDeduction: input.monthlyPostTaxDeduction ?? 0,
    sippAnnual: input.sippAnnual,
  }).takeHomeAfterDeduction;
}
