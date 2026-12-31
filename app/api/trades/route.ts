import { NextRequest, NextResponse } from "next/server";
import { createTrade, listTradeTags, listTrades, tradeStats } from "@/lib/services/trades";
import { createTradeSchema } from "@/lib/validators/trades";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams;
    return NextResponse.json({
      trades: listTrades({
        status: params.get("status"),
        q: params.get("q"),
        kind: params.get("kind"),
      }),
      tags: listTradeTags(),
      stats: tradeStats(),
    });
  } catch (err) {
    console.error("[GET /api/trades]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: "Failed to list trades", detail: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createTradeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 422 }
    );
  }

  try {
    const trade = createTrade(parsed.data);
    return NextResponse.json(trade, { status: 201 });
  } catch (err) {
    console.error("[POST /api/trades]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: "Failed to create trade", detail: message }, { status: 500 });
  }
}
