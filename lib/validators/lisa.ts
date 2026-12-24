import { z } from "zod";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be ISO date (YYYY-MM-DD)");

export const updateLisaSettingsSchema = z.object({
  accountId: z.string().min(1),
  openedOn: isoDate.nullable().optional(),
  holdUntil: isoDate.nullable().optional(),
  holdNote: z.string().max(500).nullable().optional(),
});

export const createLisaContributionSchema = z.object({
  accountId: z.string().min(1),
  date: isoDate,
  amountGbp: z.number().positive().max(4_000),
  bonusReceived: z.boolean().optional(),
  notes: z.string().max(500).optional(),
});

export const updateLisaContributionSchema = z.object({
  bonusReceived: z.boolean().optional(),
  notes: z.string().max(500).nullable().optional(),
});

export type UpdateLisaSettingsInput = z.infer<typeof updateLisaSettingsSchema>;
export type CreateLisaContributionInput = z.infer<typeof createLisaContributionSchema>;
export type UpdateLisaContributionInput = z.infer<typeof updateLisaContributionSchema>;
