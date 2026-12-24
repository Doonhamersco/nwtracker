import { describe, expect, it } from "vitest";
import {
  awardsFor,
  calculateTakeHome,
  forecastTakeHome,
  payPointFor,
  salaryForMonth,
  scaleAfterAwards,
} from "@/lib/engine/police-pay";

describe("Police Scotland take-home", () => {
  it("matches the verified £34,001 site figures without student loan", () => {
    const result = calculateTakeHome(34_001, {
      studentLoan: false,
      monthlyPostTaxDeduction: 0,
    });
    expect(Math.round(result.pension * 100) / 100).toBe(4_658.14);
    expect(Math.round(result.tax * 100) / 100).toBe(3_314.9);
    expect(Math.round(result.ni * 100) / 100).toBe(1_714.48);
    expect(Math.round(result.netAnnual * 100) / 100).toBe(24_313.48);
    expect(result.siteTakeHome).toBe(2_026.12);
  });

  it("is £1,974.58 at point 0 with Plan 4 and £50 deductions", () => {
    const result = calculateTakeHome(34_001, {
      studentLoan: true,
      monthlyPostTaxDeduction: 50,
    });
    expect(result.siteTakeHome).toBe(2_024.58);
    expect(result.takeHomeAfterDeduction).toBe(1_974.58);
  });

  it("applies April awards and September increments", () => {
    expect(payPointFor(2026, 12)).toBe(0);
    expect(awardsFor(2027, 3)).toBe(0);
    expect(awardsFor(2027, 4)).toBe(1);
    expect(salaryForMonth(2027, 4).salary).toBe(35_191);
    expect(payPointFor(2027, 9)).toBe(1);
    expect(scaleAfterAwards(1)[1]).toBe(38_290);
  });

  it("forecasts current take-home and the next April/September step-ups", () => {
    const forecast = forecastTakeHome("2026-12-24", {
      incrementStart: "2026-09-01",
      payAwardRate: 0.035,
      pensionRate: 0.137,
      studentLoan: true,
      monthlyPostTaxDeduction: 50,
    });
    expect(forecast.current.breakdown.takeHomeAfterDeduction).toBe(1_974.58);
    expect(forecast.nextStepUps[0]?.label).toBe("Apr 2027");
    expect(forecast.nextStepUps[1]?.label).toBe("Sep 2027");
  });
});
