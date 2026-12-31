import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import {
  tradeImages,
  tradeUpdates,
  trades,
  type HypotheticalOutcome,
  type TradeDirection,
  type TradeStatus,
  type TradeUpdateType,
} from "@/db/schema";
import { holdDurationDays } from "@/lib/trades/duration";
import {
  parseHypotheticalOutcome,
  resolveHypotheticalOutcome,
} from "@/lib/trades/hypothetical";
import { resolveTradePnl } from "@/lib/trades/pnl";
import { computeTradeStats, type TradeStats } from "@/lib/trades/stats";
import { parseTags, serializeTags, uniqueTags } from "@/lib/trades/tags";
import { activeDataDir } from "@/lib/users/context";
import type {
  CreateTradeInput,
  CreateTradeUpdateInput,
  UpdateTradeInput,
  UpdateTradeUpdateInput,
} from "@/lib/validators/trades";

export class TradeValidationError extends Error {}

export type TradeRow = typeof trades.$inferSelect;
export type TradeUpdateRow = typeof tradeUpdates.$inferSelect;
export type TradeImageRow = typeof tradeImages.$inferSelect;

export interface TradeImage {
  id: string;
  tradeId: string;
  updateId: string | null;
  displayName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface TradeUpdate {
  id: string;
  tradeId: string;
  type: TradeUpdateType;
  occurredAt: string;
  content: string;
  priceSnapshot: number | null;
  pnlGbpSnapshot: number | null;
  pnlPctSnapshot: number | null;
  createdAt: string;
  updatedAt: string;
  images: TradeImage[];
}

export interface Trade {
  id: string;
  ticker: string;
  title: string | null;
  direction: TradeDirection;
  status: TradeStatus;
  timeframe: string | null;
  openedAt: string;
  closedAt: string | null;
  positionSizeGbp: number | null;
  entryPrice: number | null;
  stopLoss: number | null;
  targetPrice: number | null;
  exitPrice: number | null;
  currency: string;
  pnlGbp: number | null;
  pnlPct: number | null;
  pnlOverridden: boolean;
  tags: string[];
  thesis: string | null;
  isHypothetical: boolean;
  hypotheticalOutcome: HypotheticalOutcome | null;
  resolvedHypotheticalOutcome: HypotheticalOutcome | null;
  createdAt: string;
  updatedAt: string;
  holdDays: number | null;
  updateCount: number;
  imageCount: number;
  images: TradeImage[];
  updates: TradeUpdate[];
}

export interface TradeListItem extends Omit<Trade, "updates" | "images"> {
  images: TradeImage[];
}

export type { TradeStats };

export interface TradeListQuery {
  status?: string | null;
  q?: string | null;
  kind?: string | null;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]);

export function listTrades(query: TradeListQuery = {}): TradeListItem[] {
  const rows = db
    .select()
    .from(trades)
    .orderBy(desc(trades.openedAt), desc(trades.createdAt))
    .all();

  const status = parseStatusFilter(query.status);
  const kind = parseKindFilter(query.kind);
  const q = query.q?.trim().toLowerCase() ?? "";

  return rows
    .map((row) => toTradeListItem(row))
    .filter((trade) => {
      if (status && trade.status !== status) return false;
      if (kind === "real" && trade.isHypothetical) return false;
      if (kind === "hypothetical" && !trade.isHypothetical) return false;
      if (!q) return true;
      const haystack = [trade.ticker, trade.title ?? "", ...trade.tags]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
}

export function listTradeTags(): string[] {
  const tags: string[] = [];
  for (const trade of listTrades()) {
    tags.push(...trade.tags);
  }
  return uniqueTags(tags).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

export function tradeStats(): TradeStats {
  const all = db.select().from(trades).all();
  return computeTradeStats(
    all.map((trade) => ({
      status: trade.status,
      isHypothetical: Boolean(trade.isHypothetical),
      pnlGbp: trade.pnlGbp ?? null,
      pnlPct: trade.pnlPct ?? null,
      hypotheticalOutcome: parseHypotheticalOutcome(trade.hypotheticalOutcome),
    }))
  );
}

export function getTradeById(id: string): Trade | null {
  const [row] = db.select().from(trades).where(eq(trades.id, id)).all();
  if (!row) return null;
  return toTrade(row);
}

export function createTrade(input: CreateTradeInput): Trade {
  const id = randomUUID();
  const direction = input.direction ?? "long";
  const status = input.status ?? "open";
  const pnl = resolveTradePnl({
    direction,
    entryPrice: input.entryPrice ?? null,
    exitPrice: input.exitPrice ?? null,
    positionSizeGbp: input.positionSizeGbp ?? null,
    pnlGbp: input.pnlGbp,
    pnlPct: input.pnlPct,
    pnlOverridden: input.pnlOverridden,
  });

  db.insert(trades)
    .values({
      id,
      ticker: input.ticker.trim().toUpperCase(),
      title: blankToNull(input.title),
      direction,
      status,
      timeframe: blankToNull(input.timeframe),
      openedAt: input.openedAt,
      closedAt: status === "closed" ? (input.closedAt ?? todayIsoDate()) : (input.closedAt ?? null),
      positionSizeGbp: input.positionSizeGbp ?? null,
      entryPrice: input.entryPrice ?? null,
      stopLoss: input.stopLoss ?? null,
      targetPrice: input.targetPrice ?? null,
      exitPrice: input.exitPrice ?? null,
      currency: (input.currency ?? "USD").trim().toUpperCase(),
      pnlGbp: pnl.pnlGbp,
      pnlPct: pnl.pnlPct,
      pnlOverridden: pnl.pnlOverridden,
      tags: serializeTags(input.tags),
      thesis: blankToNull(input.thesis),
      isHypothetical: Boolean(input.isHypothetical),
      hypotheticalOutcome: storedHypotheticalOutcome(
        Boolean(input.isHypothetical),
        input.hypotheticalOutcome
      ),
    })
    .run();

  return requireTrade(id);
}

export function updateTrade(id: string, input: UpdateTradeInput): Trade {
  const existing = requireTradeRow(id);
  const direction = input.direction ?? existing.direction;
  const status = input.status ?? existing.status;
  const entryPrice = input.entryPrice !== undefined ? input.entryPrice : existing.entryPrice;
  const exitPrice = input.exitPrice !== undefined ? input.exitPrice : existing.exitPrice;
  const positionSizeGbp =
    input.positionSizeGbp !== undefined ? input.positionSizeGbp : existing.positionSizeGbp;
  const pnlOverridden =
    input.pnlOverridden !== undefined ? input.pnlOverridden : Boolean(existing.pnlOverridden);
  const pnl = resolveTradePnl({
    direction,
    entryPrice,
    exitPrice,
    positionSizeGbp,
    pnlGbp: input.pnlGbp !== undefined ? input.pnlGbp : existing.pnlGbp,
    pnlPct: input.pnlPct !== undefined ? input.pnlPct : existing.pnlPct,
    pnlOverridden,
  });

  let closedAt = input.closedAt !== undefined ? input.closedAt : existing.closedAt;
  if (status === "closed" && !closedAt) closedAt = todayIsoDate();
  if (status !== "closed" && input.status !== undefined && input.closedAt === undefined) {
    closedAt = existing.closedAt;
  }

  const isHypothetical =
    input.isHypothetical !== undefined ? Boolean(input.isHypothetical) : Boolean(existing.isHypothetical);
  const hypotheticalOutcome = storedHypotheticalOutcome(
    isHypothetical,
    input.hypotheticalOutcome !== undefined
      ? input.hypotheticalOutcome
      : parseHypotheticalOutcome(existing.hypotheticalOutcome)
  );

  db.update(trades)
    .set({
      ...(input.ticker !== undefined && { ticker: input.ticker.trim().toUpperCase() }),
      ...(input.title !== undefined && { title: blankToNull(input.title) }),
      direction,
      status,
      ...(input.timeframe !== undefined && { timeframe: blankToNull(input.timeframe) }),
      ...(input.openedAt !== undefined && { openedAt: input.openedAt }),
      closedAt,
      positionSizeGbp,
      entryPrice,
      stopLoss: input.stopLoss !== undefined ? input.stopLoss : existing.stopLoss,
      targetPrice: input.targetPrice !== undefined ? input.targetPrice : existing.targetPrice,
      exitPrice,
      ...(input.currency !== undefined && { currency: input.currency.trim().toUpperCase() }),
      pnlGbp: pnl.pnlGbp,
      pnlPct: pnl.pnlPct,
      pnlOverridden: pnl.pnlOverridden,
      ...(input.tags !== undefined && { tags: serializeTags(input.tags) }),
      ...(input.thesis !== undefined && { thesis: blankToNull(input.thesis) }),
      isHypothetical,
      hypotheticalOutcome,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(trades.id, id))
    .run();

  return requireTrade(id);
}

export function deleteTrade(id: string): void {
  requireTradeRow(id);
  for (const image of listTradeImageRows(id)) {
    removeImageFile(image);
  }
  db.delete(trades).where(eq(trades.id, id)).run();
}

export function createTradeUpdate(tradeId: string, input: CreateTradeUpdateInput): TradeUpdate {
  requireTradeRow(tradeId);
  const id = randomUUID();
  db.insert(tradeUpdates)
    .values({
      id,
      tradeId,
      type: input.type ?? "thought",
      occurredAt: input.occurredAt ?? new Date().toISOString(),
      content: input.content.trim(),
      priceSnapshot: input.priceSnapshot ?? null,
      pnlGbpSnapshot: input.pnlGbpSnapshot ?? null,
      pnlPctSnapshot: input.pnlPctSnapshot ?? null,
    })
    .run();
  touchTrade(tradeId);
  return requireUpdate(tradeId, id);
}

export function updateTradeUpdate(
  tradeId: string,
  updateId: string,
  input: UpdateTradeUpdateInput
): TradeUpdate {
  requireUpdateRow(tradeId, updateId);
  db.update(tradeUpdates)
    .set({
      ...(input.type !== undefined && { type: input.type }),
      ...(input.occurredAt !== undefined && { occurredAt: input.occurredAt }),
      ...(input.content !== undefined && { content: input.content.trim() }),
      ...(input.priceSnapshot !== undefined && { priceSnapshot: input.priceSnapshot }),
      ...(input.pnlGbpSnapshot !== undefined && { pnlGbpSnapshot: input.pnlGbpSnapshot }),
      ...(input.pnlPctSnapshot !== undefined && { pnlPctSnapshot: input.pnlPctSnapshot }),
      updatedAt: new Date().toISOString(),
    })
    .where(eq(tradeUpdates.id, updateId))
    .run();
  touchTrade(tradeId);
  return requireUpdate(tradeId, updateId);
}

export function deleteTradeUpdate(tradeId: string, updateId: string): void {
  requireUpdateRow(tradeId, updateId);
  for (const image of listTradeImageRows(tradeId, updateId)) {
    removeImageFile(image);
  }
  db.delete(tradeUpdates).where(eq(tradeUpdates.id, updateId)).run();
  touchTrade(tradeId);
}

export function saveTradeImage(input: {
  tradeId: string;
  updateId?: string | null;
  displayName: string;
  mimeType: string;
  data: Buffer;
}): TradeImage {
  requireTradeRow(input.tradeId);
  if (input.updateId) requireUpdateRow(input.tradeId, input.updateId);
  if (
    input.displayName.includes("..") ||
    input.displayName.includes("/") ||
    input.displayName.includes("\\")
  ) {
    throw new TradeValidationError("Invalid storage path");
  }
  if (!isAcceptedImage(input.mimeType, input.displayName)) {
    throw new TradeValidationError("Only image files can be attached");
  }
  if (input.data.length > MAX_IMAGE_BYTES) {
    throw new TradeValidationError("Image is larger than 10 MB");
  }

  const id = randomUUID();
  const storagePath = path.join("files", id, input.displayName);
  const absolutePath = resolveStoragePath(storagePath);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.writeFileSync(absolutePath, input.data);

  db.insert(tradeImages)
    .values({
      id,
      tradeId: input.tradeId,
      updateId: input.updateId ?? null,
      displayName: input.displayName,
      mimeType: input.mimeType || "application/octet-stream",
      sizeBytes: input.data.length,
      storagePath,
    })
    .run();

  touchTrade(input.tradeId);
  return toTradeImage(requireImageRow(id));
}

export function getTradeImage(
  id: string
): { row: TradeImageRow; absolutePath: string } | null {
  const [row] = db.select().from(tradeImages).where(eq(tradeImages.id, id)).all();
  if (!row) return null;
  return { row, absolutePath: resolveStoragePath(row.storagePath) };
}

export function deleteTradeImage(id: string): void {
  const result = getTradeImage(id);
  if (!result) throw new Error(`Trade image not found: ${id}`);
  removeImageFile(result.row);
  db.delete(tradeImages).where(eq(tradeImages.id, id)).run();
  touchTrade(result.row.tradeId);
}

function toTrade(row: TradeRow): Trade {
  const images = listTradeImageRows(row.id).map(toTradeImage);
  const updates = listUpdateRows(row.id).map((update) => ({
    ...toTradeUpdate(update),
    images: images.filter((image) => image.updateId === update.id),
  }));
  return {
    ...toTradeBase(row, images, updates.length),
    images: images.filter((image) => image.updateId == null),
    updates,
  };
}

function toTradeListItem(row: TradeRow): TradeListItem {
  const images = listTradeImageRows(row.id).map(toTradeImage);
  const updateCount = listUpdateRows(row.id).length;
  return {
    ...toTradeBase(row, images, updateCount),
    images,
  };
}

function toTradeBase(row: TradeRow, images: TradeImage[], updateCount: number) {
  return {
    id: row.id,
    ticker: row.ticker,
    title: blankToNull(row.title),
    direction: row.direction,
    status: row.status,
    timeframe: blankToNull(row.timeframe),
    openedAt: row.openedAt,
    closedAt: row.closedAt ?? null,
    positionSizeGbp: row.positionSizeGbp ?? null,
    entryPrice: row.entryPrice ?? null,
    stopLoss: row.stopLoss ?? null,
    targetPrice: row.targetPrice ?? null,
    exitPrice: row.exitPrice ?? null,
    currency: row.currency,
    pnlGbp: row.pnlGbp ?? null,
    pnlPct: row.pnlPct ?? null,
    pnlOverridden: Boolean(row.pnlOverridden),
    tags: parseTags(row.tags),
    thesis: blankToNull(row.thesis),
    isHypothetical: Boolean(row.isHypothetical),
    hypotheticalOutcome: parseHypotheticalOutcome(row.hypotheticalOutcome),
    resolvedHypotheticalOutcome: resolveHypotheticalOutcome({
      isHypothetical: Boolean(row.isHypothetical),
      status: row.status,
      hypotheticalOutcome: row.hypotheticalOutcome,
      pnlGbp: row.pnlGbp ?? null,
      pnlPct: row.pnlPct ?? null,
    }),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    holdDays: holdDurationDays(row.openedAt, row.status === "closed" ? row.closedAt : null),
    updateCount,
    imageCount: images.length,
  };
}

function toTradeUpdate(row: TradeUpdateRow): Omit<TradeUpdate, "images"> {
  return {
    id: row.id,
    tradeId: row.tradeId,
    type: row.type,
    occurredAt: row.occurredAt,
    content: row.content,
    priceSnapshot: row.priceSnapshot ?? null,
    pnlGbpSnapshot: row.pnlGbpSnapshot ?? null,
    pnlPctSnapshot: row.pnlPctSnapshot ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toTradeImage(row: TradeImageRow): TradeImage {
  return {
    id: row.id,
    tradeId: row.tradeId,
    updateId: row.updateId ?? null,
    displayName: row.displayName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    uploadedAt: row.uploadedAt,
  };
}

function listUpdateRows(tradeId: string): TradeUpdateRow[] {
  return db
    .select()
    .from(tradeUpdates)
    .where(eq(tradeUpdates.tradeId, tradeId))
    .orderBy(asc(tradeUpdates.occurredAt), asc(tradeUpdates.createdAt))
    .all();
}

function listTradeImageRows(tradeId: string, updateId?: string): TradeImageRow[] {
  if (updateId) {
    return db
      .select()
      .from(tradeImages)
      .where(and(eq(tradeImages.tradeId, tradeId), eq(tradeImages.updateId, updateId)))
      .all();
  }
  return db.select().from(tradeImages).where(eq(tradeImages.tradeId, tradeId)).all();
}

function requireTrade(id: string): Trade {
  const trade = getTradeById(id);
  if (!trade) throw new Error(`Trade not found: ${id}`);
  return trade;
}

function requireTradeRow(id: string): TradeRow {
  const [row] = db.select().from(trades).where(eq(trades.id, id)).all();
  if (!row) throw new Error(`Trade not found: ${id}`);
  return row;
}

function requireUpdate(tradeId: string, updateId: string): TradeUpdate {
  const trade = requireTrade(tradeId);
  const update = trade.updates.find((item) => item.id === updateId);
  if (!update) throw new Error(`Trade update not found: ${updateId}`);
  return update;
}

function requireUpdateRow(tradeId: string, updateId: string): TradeUpdateRow {
  const [row] = db
    .select()
    .from(tradeUpdates)
    .where(and(eq(tradeUpdates.id, updateId), eq(tradeUpdates.tradeId, tradeId)))
    .all();
  if (!row) throw new Error(`Trade update not found: ${updateId}`);
  return row;
}

function requireImageRow(id: string): TradeImageRow {
  const [row] = db.select().from(tradeImages).where(eq(tradeImages.id, id)).all();
  if (!row) throw new Error(`Trade image not found: ${id}`);
  return row;
}

function touchTrade(id: string): void {
  db.update(trades)
    .set({ updatedAt: new Date().toISOString() })
    .where(eq(trades.id, id))
    .run();
}

function resolveStoragePath(relativePath: string): string {
  const root = path.resolve(activeDataDir());
  const absolute = path.resolve(root, relativePath);
  if (absolute !== root && !absolute.startsWith(root + path.sep)) {
    throw new TradeValidationError("Invalid storage path");
  }
  return absolute;
}

function removeImageFile(row: TradeImageRow): void {
  const absolutePath = resolveStoragePath(row.storagePath);
  if (fs.existsSync(absolutePath)) {
    fs.rmSync(absolutePath, { force: true });
    const dir = path.dirname(absolutePath);
    try {
      fs.rmdirSync(dir);
    } catch {
      // Directory may not be empty.
    }
  }
}

function parseStatusFilter(value: string | null | undefined): TradeStatus | null {
  if (value === "open" || value === "closed" || value === "watching") return value;
  return null;
}

function parseKindFilter(value: string | null | undefined): "real" | "hypothetical" | null {
  if (value === "real" || value === "hypothetical") return value;
  return null;
}

function storedHypotheticalOutcome(
  isHypothetical: boolean,
  outcome: HypotheticalOutcome | null | undefined
): HypotheticalOutcome | null {
  if (!isHypothetical) return null;
  return parseHypotheticalOutcome(outcome ?? null);
}

function isAcceptedImage(mimeType: string, displayName: string): boolean {
  if (mimeType.startsWith("image/") || ACCEPTED_IMAGE_TYPES.has(mimeType)) return true;
  return /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(displayName);
}

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function blankToNull(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}
