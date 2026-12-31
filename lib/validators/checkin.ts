import { z } from "zod";

export const submitValuationSchema = z.object({
  accountId: z.string().uuid(),
  valueNative: z.number().finite(),
  isCarriedForward: z.boolean(),
  netDepositGbp: z.number().finite().nullable().optional(),
});

export const submitMetricReadingSchema = z.object({
  metricId: z.string().uuid(),
  value: z.number().finite(),
  notes: z.string().optional(),
});

export const commitCheckinSchema = z.object({
  valuations: z.array(submitValuationSchema).min(1, "At least one valuation required"),
  metrics: z.array(submitMetricReadingSchema),
  notes: z.string().max(1000).optional(),
  isPartial: z.boolean().default(false),
  takenAt: z.string().datetime().optional(),
});

export const updateSnapshotValuationSchema = z
  .object({
    accountId: z.string().uuid(),
    valueNative: z.number().finite().optional(),
    netDepositGbp: z.number().finite().nullable().optional(),
  })
  .refine(
    (value) => value.valueNative !== undefined || value.netDepositGbp !== undefined,
    { message: "Each valuation update needs valueNative or netDepositGbp" }
  );

export const updateSnapshotSchema = z
  .object({
    notes: z.string().max(1000).nullable().optional(),
    valuations: z.array(updateSnapshotValuationSchema).min(1).optional(),
  })
  .refine((value) => value.notes !== undefined || (value.valuations?.length ?? 0) > 0, {
    message: "Provide notes or at least one valuation to update",
  });

export type CommitCheckinPayload = z.infer<typeof commitCheckinSchema>;
export type UpdateSnapshotPayload = z.infer<typeof updateSnapshotSchema>;
