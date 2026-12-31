import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const tradeDirectionEnum = ["long", "short"] as const;
export type TradeDirection = (typeof tradeDirectionEnum)[number];

export const tradeStatusEnum = ["open", "closed", "watching"] as const;
export type TradeStatus = (typeof tradeStatusEnum)[number];

export const tradeUpdateTypeEnum = [
  "thought",
  "thesis_update",
  "scale",
  "exit",
] as const;
export type TradeUpdateType = (typeof tradeUpdateTypeEnum)[number];

export const hypotheticalOutcomeEnum = ["successful", "unsuccessful"] as const;
export type HypotheticalOutcome = (typeof hypotheticalOutcomeEnum)[number];

export const trades = sqliteTable(
  "trades",
  {
    id: text("id").primaryKey(),
    ticker: text("ticker").notNull(),
    title: text("title"),
    direction: text("direction", { enum: tradeDirectionEnum }).notNull().default("long"),
    status: text("status", { enum: tradeStatusEnum }).notNull().default("open"),
    timeframe: text("timeframe"),
    openedAt: text("opened_at").notNull(),
    closedAt: text("closed_at"),
    positionSizeGbp: real("position_size_gbp"),
    entryPrice: real("entry_price"),
    stopLoss: real("stop_loss"),
    targetPrice: real("target_price"),
    exitPrice: real("exit_price"),
    currency: text("currency").notNull().default("USD"),
    pnlGbp: real("pnl_gbp"),
    pnlPct: real("pnl_pct"),
    pnlOverridden: integer("pnl_overridden", { mode: "boolean" }).notNull().default(false),
    tags: text("tags").notNull().default("[]"),
    thesis: text("thesis"),
    isHypothetical: integer("is_hypothetical", { mode: "boolean" }).notNull().default(false),
    hypotheticalOutcome: text("hypothetical_outcome", { enum: hypotheticalOutcomeEnum }),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [
    index("trades_status_idx").on(t.status),
    index("trades_ticker_idx").on(t.ticker),
    index("trades_opened_at_idx").on(t.openedAt),
    index("trades_is_hypothetical_idx").on(t.isHypothetical),
  ]
);

export const tradeUpdates = sqliteTable(
  "trade_updates",
  {
    id: text("id").primaryKey(),
    tradeId: text("trade_id")
      .notNull()
      .references(() => trades.id, { onDelete: "cascade" }),
    type: text("type", { enum: tradeUpdateTypeEnum }).notNull().default("thought"),
    occurredAt: text("occurred_at").notNull(),
    content: text("content").notNull(),
    priceSnapshot: real("price_snapshot"),
    pnlGbpSnapshot: real("pnl_gbp_snapshot"),
    pnlPctSnapshot: real("pnl_pct_snapshot"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [
    index("trade_updates_trade_id_idx").on(t.tradeId),
    index("trade_updates_occurred_at_idx").on(t.occurredAt),
  ]
);

export const tradeImages = sqliteTable(
  "trade_images",
  {
    id: text("id").primaryKey(),
    tradeId: text("trade_id")
      .notNull()
      .references(() => trades.id, { onDelete: "cascade" }),
    updateId: text("update_id").references(() => tradeUpdates.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    storagePath: text("storage_path").notNull().unique(),
    uploadedAt: text("uploaded_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [
    index("trade_images_trade_id_idx").on(t.tradeId),
    index("trade_images_update_id_idx").on(t.updateId),
  ]
);
