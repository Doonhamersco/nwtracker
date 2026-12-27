import { describe, expect, it } from "vitest";
import {
  formatTenPointRating,
  isTenPointRating,
  starRatingToTenPoint,
} from "@/lib/films/rating";
import { createFilmSchema } from "@/lib/validators/films";

describe("ten-point film ratings", () => {
  it("accepts whole numbers from 1 to 10", () => {
    expect(isTenPointRating(1)).toBe(true);
    expect(isTenPointRating(10)).toBe(true);
    expect(isTenPointRating(7)).toBe(true);
  });

  it("rejects half-stars, zero, and values above 10", () => {
    expect(isTenPointRating(4.5)).toBe(false);
    expect(isTenPointRating(0)).toBe(false);
    expect(isTenPointRating(11)).toBe(false);
  });

  it("formats a rating as n/10", () => {
    expect(formatTenPointRating(8)).toBe("8/10");
    expect(formatTenPointRating(null)).toBe("");
  });

  it("maps old half-star scores onto the 10-point scale", () => {
    expect(starRatingToTenPoint(0.5)).toBe(1);
    expect(starRatingToTenPoint(4.5)).toBe(9);
    expect(starRatingToTenPoint(5)).toBe(10);
  });

  it("rejects a 5-star payload at the API boundary", () => {
    const parsed = createFilmSchema.safeParse({
      title: "Inception",
      watchedDate: "2026-12-20",
      rating: 4.5,
    });
    expect(parsed.success).toBe(false);
  });

  it("accepts a 10-point payload", () => {
    const parsed = createFilmSchema.safeParse({
      title: "Inception",
      watchedDate: "2026-12-20",
      rating: 9,
    });
    expect(parsed.success).toBe(true);
  });
});
