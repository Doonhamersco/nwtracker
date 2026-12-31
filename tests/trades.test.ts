import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import fs from "fs";
import os from "os";
import path from "path";
import { resetAllTables } from "./helpers/test-db";
import { tradeImages, tradeUpdates, trades } from "@/db/schema";
import { calculateTradePnl, resolveTradePnl } from "@/lib/trades/pnl";
import { holdDurationDays } from "@/lib/trades/duration";

vi.mock("@/db/client", async () => {
  const { createTestDb } = await import("./helpers/test-db");
  const { db, sqlite } = createTestDb();
  return { db, _sqlite: sqlite };
});

const {
  createTrade,
  createTradeUpdate,
  deleteTrade,
  deleteTradeImage,
  deleteTradeUpdate,
  getTradeById,
  getTradeImage,
  listTrades,
  saveTradeImage,
  tradeStats,
  updateTrade,
  updateTradeUpdate,
} = await import("@/lib/services/trades");
const { GET, POST } = await import("@/app/api/trades/route");
const { PATCH, DELETE } = await import("@/app/api/trades/[id]/route");
const { POST: POST_UPDATE } = await import("@/app/api/trades/[id]/updates/route");
const { PATCH: PATCH_UPDATE, DELETE: DELETE_UPDATE } = await import(
  "@/app/api/trades/[id]/updates/[updateId]/route"
);
const { POST: POST_IMAGE } = await import("@/app/api/trades/[id]/images/route");
const { GET: GET_IMAGE, DELETE: DELETE_IMAGE } = await import("@/app/api/trades/images/[id]/route");

const clientModule = await import("@/db/client");
const { db } = clientModule;
const sqlite = (clientModule as unknown as { _sqlite: import("better-sqlite3").Database })._sqlite;

let tmpDir = "";

beforeEach(() => {
  resetAllTables(sqlite);
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nwtracker-trades-"));
  process.env.DATA_DIR = tmpDir;
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  delete process.env.DATA_DIR;
});

function sampleTrade(overrides: Partial<Parameters<typeof createTrade>[0]> = {}) {
  return createTrade({
    ticker: "soxl",
    title: "Semis continuation",
    direction: "long",
    status: "open",
    timeframe: "Multi-week",
    openedAt: "2026-12-07",
    entryPrice: 40,
    exitPrice: 44,
    positionSizeGbp: 2000,
    stopLoss: 36,
    targetPrice: 50,
    currency: "usd",
    tags: ["semis", "swing"],
    thesis: "Weekly higher low held.",
    ...overrides,
  });
}

describe("trade P&L", () => {
  it("calculates long and short P&L from entry, exit, and size", () => {
    expect(
      calculateTradePnl({
        direction: "long",
        entryPrice: 40,
        exitPrice: 44,
        positionSizeGbp: 2000,
      })
    ).toEqual({ pnlGbp: 200, pnlPct: 10 });

    expect(
      calculateTradePnl({
        direction: "short",
        entryPrice: 40,
        exitPrice: 36,
        positionSizeGbp: 2000,
      })
    ).toEqual({ pnlGbp: 200, pnlPct: 10 });
  });

  it("keeps a manual override instead of the calculated figure", () => {
    expect(
      resolveTradePnl({
        direction: "long",
        entryPrice: 40,
        exitPrice: 44,
        positionSizeGbp: 2000,
        pnlGbp: 175.5,
        pnlPct: 8.78,
        pnlOverridden: true,
      })
    ).toEqual({ pnlGbp: 175.5, pnlPct: 8.78, pnlOverridden: true });
  });
});

describe("hold duration", () => {
  it("counts days between open and close, or from open to today", () => {
    expect(holdDurationDays("2026-10-14", "2026-11-21")).toBe(38);
    expect(holdDurationDays("2026-12-07", null, new Date("2026-12-31T12:00:00"))).toBe(24);
  });
});

describe("trade CRUD", () => {
  it("creates, lists, updates, and deletes a trade", () => {
    const created = sampleTrade();
    expect(created.ticker).toBe("SOXL");
    expect(created.currency).toBe("USD");
    expect(created.thesis).toBe("Weekly higher low held.");
    expect(created.pnlGbp).toBe(200);
    expect(created.pnlPct).toBe(10);
    expect(created.pnlOverridden).toBe(false);

    const listed = listTrades({ q: "swing" });
    expect(listed).toHaveLength(1);
    expect(listed[0]?.id).toBe(created.id);

    const overridden = updateTrade(created.id, {
      pnlGbp: 150,
      pnlPct: 7.5,
      pnlOverridden: true,
    });
    expect(overridden.pnlGbp).toBe(150);
    expect(overridden.pnlOverridden).toBe(true);

    const closed = updateTrade(created.id, { status: "closed", closedAt: "2026-12-28" });
    expect(closed.status).toBe("closed");
    expect(closed.holdDays).toBe(21);
    expect(tradeStats().closedCount).toBe(1);
    expect(tradeStats().realisedPnlGbp).toBe(150);
    expect(tradeStats().winRate).toBe(100);

    deleteTrade(created.id);
    expect(getTradeById(created.id)).toBeNull();
    expect(db.select().from(trades).all()).toHaveLength(0);
  });

  it("filters by status and searches ticker or title", () => {
    sampleTrade();
    sampleTrade({
      ticker: "BTC",
      title: "Range reclaim",
      status: "closed",
      openedAt: "2026-10-14",
      closedAt: "2026-11-21",
      tags: ["crypto"],
    });
    sampleTrade({
      ticker: "NVDA",
      status: "watching",
      tags: ["ai"],
      thesis: "Wait for a monthly higher low.",
    });

    expect(listTrades({ status: "open" }).map((trade) => trade.ticker)).toEqual(["SOXL"]);
    expect(listTrades({ status: "watching" }).map((trade) => trade.ticker)).toEqual(["NVDA"]);
    expect(listTrades({ q: "reclaim" }).map((trade) => trade.ticker)).toEqual(["BTC"]);
    expect(tradeStats()).toMatchObject({ openCount: 1, closedCount: 1, watchingCount: 1 });
  });
});

describe("trade journal updates", () => {
  it("keeps the original thesis and records timestamped thesis updates", () => {
    const trade = sampleTrade();
    const thought = createTradeUpdate(trade.id, {
      type: "thought",
      occurredAt: "2026-12-12T16:30:00.000Z",
      content: "Held the 41 area.",
      priceSnapshot: 43.1,
    });
    const thesisUpdate = createTradeUpdate(trade.id, {
      type: "thesis_update",
      occurredAt: "2026-12-19T20:05:00.000Z",
      content: "Now a continuation rather than a bounce.",
      pnlGbpSnapshot: 194,
      pnlPctSnapshot: 7.76,
    });

    const loaded = getTradeById(trade.id);
    expect(loaded?.thesis).toBe("Weekly higher low held.");
    expect(loaded?.updates.map((update) => update.type)).toEqual(["thought", "thesis_update"]);
    expect(loaded?.updates[1]?.occurredAt).toBe("2026-12-19T20:05:00.000Z");
    expect(loaded?.updateCount).toBe(2);

    const edited = updateTradeUpdate(trade.id, thought.id, {
      content: "Held the 41 area on the daily.",
      occurredAt: "2026-12-12T17:00:00.000Z",
    });
    expect(edited.content).toBe("Held the 41 area on the daily.");
    expect(edited.occurredAt).toBe("2026-12-12T17:00:00.000Z");

    deleteTradeUpdate(trade.id, thesisUpdate.id);
    expect(getTradeById(trade.id)?.updates).toHaveLength(1);
  });
});

describe("trade images", () => {
  it("stores image metadata on disk and cascades deletes", () => {
    const trade = sampleTrade();
    const update = createTradeUpdate(trade.id, {
      content: "Chart attached.",
      occurredAt: "2026-12-20T10:00:00.000Z",
    });
    const image = saveTradeImage({
      tradeId: trade.id,
      updateId: update.id,
      displayName: "weekly.png",
      mimeType: "image/png",
      data: Buffer.from("png-bytes"),
    });

    expect(image.displayName).toBe("weekly.png");
    expect(image.updateId).toBe(update.id);
    expect(getTradeById(trade.id)?.imageCount).toBe(1);
    expect(getTradeById(trade.id)?.updates[0]?.images).toHaveLength(1);

    const stored = getTradeImage(image.id);
    expect(stored).not.toBeNull();
    expect(fs.existsSync(stored!.absolutePath)).toBe(true);
    expect(fs.readFileSync(stored!.absolutePath).toString()).toBe("png-bytes");

    deleteTradeImage(image.id);
    expect(getTradeImage(image.id)).toBeNull();
    expect(fs.existsSync(stored!.absolutePath)).toBe(false);

    const again = saveTradeImage({
      tradeId: trade.id,
      displayName: "entry.jpg",
      mimeType: "image/jpeg",
      data: Buffer.from("jpg-bytes"),
    });
    deleteTrade(trade.id);
    expect(db.select().from(tradeImages).all()).toHaveLength(0);
    expect(db.select().from(tradeUpdates).all()).toHaveLength(0);
    expect(getTradeImage(again.id)).toBeNull();
  });
});

describe("trade routes", () => {
  it("validates and round-trips trades, updates, and images through the API", async () => {
    const bad = await POST(
      new NextRequest("http://localhost/api/trades", {
        method: "POST",
        body: JSON.stringify({ ticker: "", openedAt: "2026-12-07" }),
      })
    );
    expect(bad.status).toBe(422);

    const created = await POST(
      new NextRequest("http://localhost/api/trades", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticker: "SOXL",
          openedAt: "2026-12-07",
          direction: "long",
          entryPrice: 40,
          exitPrice: 44,
          positionSizeGbp: 2000,
          thesis: "Weekly higher low held.",
        }),
      })
    );
    expect(created.status).toBe(201);
    const trade = (await created.json()) as { id: string; pnlGbp: number };
    expect(trade.pnlGbp).toBe(200);

    const listed = await GET(new NextRequest("http://localhost/api/trades?status=open&q=soxl"));
    expect(listed.status).toBe(200);
    const body = (await listed.json()) as { trades: Array<{ ticker: string }>; stats: { openCount: number } };
    expect(body.trades).toHaveLength(1);
    expect(body.stats.openCount).toBe(1);

    const patched = await PATCH(
      new NextRequest("http://localhost/api/trades/" + trade.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pnlOverridden: true, pnlGbp: 90, pnlPct: 4.5 }),
      }),
      { params: Promise.resolve({ id: trade.id }) }
    );
    expect(patched.status).toBe(200);
    expect(((await patched.json()) as { pnlGbp: number }).pnlGbp).toBe(90);

    const updateRes = await POST_UPDATE(
      new NextRequest("http://localhost/api/trades/" + trade.id + "/updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "thesis_update",
          occurredAt: "2026-12-19T20:05",
          content: "Continuation thesis.",
        }),
      }),
      { params: Promise.resolve({ id: trade.id }) }
    );
    expect(updateRes.status).toBe(201);
    const update = (await updateRes.json()) as { id: string; occurredAt: string };
    expect(update.occurredAt).toBe("2026-12-19T20:05:00.000Z");

    const form = new FormData();
    form.append("file", new File([Buffer.from("chart")], "chart.png", { type: "image/png" }));
    form.append("updateId", update.id);
    const uploaded = await POST_IMAGE(
      new NextRequest("http://localhost/api/trades/" + trade.id + "/images", {
        method: "POST",
        body: form,
      }),
      { params: Promise.resolve({ id: trade.id }) }
    );
    expect(uploaded.status).toBe(201);
    const image = (await uploaded.json()) as { id: string; displayName: string };
    expect(image.displayName).toBe("chart.png");

    const served = await GET_IMAGE(new NextRequest("http://localhost/api/trades/images/" + image.id), {
      params: Promise.resolve({ id: image.id }),
    });
    expect(served.status).toBe(200);
    expect(served.headers.get("Content-Type")).toBe("image/png");

    const removedImage = await DELETE_IMAGE(
      new NextRequest("http://localhost/api/trades/images/" + image.id),
      { params: Promise.resolve({ id: image.id }) }
    );
    expect(removedImage.status).toBe(204);

    const patchedUpdate = await PATCH_UPDATE(
      new NextRequest("http://localhost/api/trades/" + trade.id + "/updates/" + update.id, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: "Continuation thesis, still valid." }),
      }),
      { params: Promise.resolve({ id: trade.id, updateId: update.id }) }
    );
    expect(patchedUpdate.status).toBe(200);

    const removedUpdate = await DELETE_UPDATE(
      new NextRequest("http://localhost/api/trades/" + trade.id + "/updates/" + update.id),
      { params: Promise.resolve({ id: trade.id, updateId: update.id }) }
    );
    expect(removedUpdate.status).toBe(204);

    const removed = await DELETE(new NextRequest("http://localhost/api/trades/" + trade.id), {
      params: Promise.resolve({ id: trade.id }),
    });
    expect(removed.status).toBe(204);
    expect(listTrades()).toEqual([]);
  });
});
