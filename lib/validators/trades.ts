import { z } from "zod";
import {
  hypotheticalOutcomeEnum,
  tradeDirectionEnum,
  tradeStatusEnum,
  tradeUpdateTypeEnum,
} from "@/db/schema";
import { uniqueTags } from "@/lib/trades/tags";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be ISO date (YYYY-MM-DD)");

const isoDateTime = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !Number.isNaN(Date.parse(normalizeDateTime(value))), {
    message: "must be a valid timestamp",
  })
  .transform((value) => new Date(normalizeDateTime(value)).toISOString());

const optionalNumber = z.number().finite().nullable().optional();

const tags = z
  .array(z.string().trim().min(1).max(40))
  .max(20)
  .transform((value) => uniqueTags(value));

const tradeFields = {
  ticker: z.string().trim().min(1).max(32),
  title: z.string().trim().max(255).nullable().optional(),
  direction: z.enum(tradeDirectionEnum).optional(),
  status: z.enum(tradeStatusEnum).optional(),
  timeframe: z.string().trim().max(40).nullable().optional(),
  openedAt: isoDate,
  closedAt: isoDate.nullable().optional(),
  positionSizeGbp: optionalNumber,
  entryPrice: optionalNumber,
  stopLoss: optionalNumber,
  targetPrice: optionalNumber,
  exitPrice: optionalNumber,
  currency: z.string().trim().min(1).max(8).optional(),
  pnlGbp: optionalNumber,
  pnlPct: optionalNumber,
  pnlOverridden: z.boolean().optional(),
  tags: tags.optional(),
  thesis: z.string().trim().max(8000).nullable().optional(),
  isHypothetical: z.boolean().optional(),
  hypotheticalOutcome: z.enum(hypotheticalOutcomeEnum).nullable().optional(),
};

export const createTradeSchema = z.object(tradeFields);

export const updateTradeSchema = z
  .object({
    ticker: tradeFields.ticker.optional(),
    title: tradeFields.title,
    direction: tradeFields.direction,
    status: tradeFields.status,
    timeframe: tradeFields.timeframe,
    openedAt: isoDate.optional(),
    closedAt: tradeFields.closedAt,
    positionSizeGbp: tradeFields.positionSizeGbp,
    entryPrice: tradeFields.entryPrice,
    stopLoss: tradeFields.stopLoss,
    targetPrice: tradeFields.targetPrice,
    exitPrice: tradeFields.exitPrice,
    currency: tradeFields.currency,
    pnlGbp: tradeFields.pnlGbp,
    pnlPct: tradeFields.pnlPct,
    pnlOverridden: tradeFields.pnlOverridden,
    tags: tradeFields.tags,
    thesis: tradeFields.thesis,
    isHypothetical: tradeFields.isHypothetical,
    hypotheticalOutcome: tradeFields.hypotheticalOutcome,
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: "No changes",
  });

const updateFields = {
  type: z.enum(tradeUpdateTypeEnum).optional(),
  occurredAt: isoDateTime.optional(),
  content: z.string().trim().min(1).max(8000),
  priceSnapshot: optionalNumber,
  pnlGbpSnapshot: optionalNumber,
  pnlPctSnapshot: optionalNumber,
};

export const createTradeUpdateSchema = z.object({
  ...updateFields,
  occurredAt: isoDateTime.optional(),
});

export const updateTradeUpdateSchema = z
  .object({
    type: updateFields.type,
    occurredAt: isoDateTime.optional(),
    content: updateFields.content.optional(),
    priceSnapshot: updateFields.priceSnapshot,
    pnlGbpSnapshot: updateFields.pnlGbpSnapshot,
    pnlPctSnapshot: updateFields.pnlPctSnapshot,
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: "No changes",
  });

export type CreateTradeInput = z.infer<typeof createTradeSchema>;
export type UpdateTradeInput = z.infer<typeof updateTradeSchema>;
export type CreateTradeUpdateInput = z.infer<typeof createTradeUpdateSchema>;
export type UpdateTradeUpdateInput = z.infer<typeof updateTradeUpdateSchema>;

function normalizeDateTime(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T00:00:00.000Z`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return `${value}:00.000Z`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(value)) return `${value}.000Z`;
  return value;
}
