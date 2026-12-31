import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { accounts } from "./accounts";

export const lisaAccountSettings = sqliteTable("lisa_account_settings", {
  accountId: text("account_id")
    .primaryKey()
    .references(() => accounts.id, { onDelete: "cascade" }),
  openedOn: text("opened_on"),
  holdUntil: text("hold_until"),
  holdNote: text("hold_note"),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const lisaContributions = sqliteTable(
  "lisa_contributions",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    amountGbp: real("amount_gbp").notNull(),
    bonusReceived: integer("bonus_received", { mode: "boolean" })
      .notNull()
      .default(false),
    bonusGbp: real("bonus_gbp").notNull(),
    notes: text("notes"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => [index("lisa_contributions_account_date_idx").on(t.accountId, t.date)]
);
