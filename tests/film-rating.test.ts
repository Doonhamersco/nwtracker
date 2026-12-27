import { describe, expect, it } from "vitest";
import {
  formatTenPointRating,
  formatTenPointScore,
  isHalfStepRating,
  isTenPointRating,
} from "@/lib/films/rating";

describe("ten-point film ratings", () => {
  it("accepts half-point values from 0.5 to 10", () => {
    expect(isTenPointRating(0.5)).toBe(true);
    expect(isTenPointRating(1)).toBe(true);
    expect(isTenPointRating(7.5)).toBe(true);
    expect(isTenPointRating(8.5)).toBe(true);
    expect(isTenPointRating(10)).toBe(true);
  });

  it("rejects values outside the half-point 10-point scale", () => {
    expect(isTenPointRating(0)).toBe(false);
    expect(isTenPointRating(0.25)).toBe(false);
    expect(isTenPointRating(4.2)).toBe(false);
    expect(isTenPointRating(10.5)).toBe(false);
    expect(isTenPointRating(11)).toBe(false);
    expect(isTenPointRating(Number.NaN)).toBe(false);
  });

  it("formats scores for display", () => {
    expect(formatTenPointScore(8)).toBe("8");
    expect(formatTenPointScore(8.5)).toBe("8.5");
    expect(formatTenPointRating(8.5)).toBe("8.5/10");
    expect(formatTenPointRating(10)).toBe("10/10");
    expect(formatTenPointRating(null)).toBe("");
    expect(isHalfStepRating(8.5)).toBe(true);
    expect(isHalfStepRating(8)).toBe(false);
  });
});
