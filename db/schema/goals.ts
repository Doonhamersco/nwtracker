import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import { lifeMetricDefinitions } from "./life-metrics";
import { accountCategoryEnum } from "./accounts";

export const goalMetricTypeEnum = [
  "NET_WORTH",
  "LIFE_METRIC",
  "ACCOUNT_CATEGORY",
  "DEBT_PAYOFF",
] as const;

export type GoalMetricType = (typeof goalMetricTypeEnum)[number];

export const goalDirectionEnum = ["increase", "decrease"] as const;

export type GoalDirection = (typeof goalDirectionEnum)[number];

export const goalOutcomeColorEnum = ["green", "orange", "red"] as const;

export type GoalOutcomeColor = (typeof goalOutcomeColorEnum)[number];

export const goals = sqliteTable("goals", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  targetValue: real("target_value").notNull(),
  targetDate: text("target_date").notNull(), // ISO date string YYYY-MM-DD
  metricType: text("metric_type", { enum: goalMetricTypeEnum }).notNull(),
  // Set when metricType = LIFE_METRIC
  linkedMetricId: text("linked_metric_id").references(
    () => lifeMetricDefinitions.id,
    { onDelete: "set null" }
  ),
  // Set when metricType = ACCOUNT_CATEGORY
  linkedCategory: text("linked_category", { enum: accountCategoryEnum }),
  // Set when metricType = DEBT_PAYOFF and the goal tracks one liability.
  // Null means the overview debt total (every LIABILITY account).
  linkedAccountId: text("linked_account_id"),
  // increase: done when current >= target. decrease: done when current <= target.
  // DEBT_PAYOFF is always stored as decrease.
  direction: text("direction", { enum: goalDirectionEnum })
    .notNull()
    .default("increase"),
  // Baseline value at goal creation — progress % computed against this
  baselineValue: real("baseline_value"),
  baselineDate: text("baseline_date"), // ISO date string
  // Set when the user marks the goal complete (ISO date YYYY-MM-DD)
  completedAt: text("completed_at"),
  // Recorded result when the goal is closed. Null keeps the live/current figure.
  actualValue: real("actual_value"),
  // Original typed spelling, so 11.10 stays distinct from 11.1 on life-metric goals.
  actualValueText: text("actual_value_text"),
  // green / orange / red for a closed goal. Null on completed rows means green.
  outcomeColor: text("outcome_color", { enum: goalOutcomeColorEnum }),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});
