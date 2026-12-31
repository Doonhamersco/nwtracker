import { NextRequest, NextResponse } from "next/server";
import { createTradeUpdate, getTradeById } from "@/lib/services/trades";
import { createTradeUpdateSchema } from "@/lib/validators/trades";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  try {
    const trade = getTradeById(id);
    if (!trade) {
      return NextResponse.json({ error: "Trade not found" }, { status: 404 });
    }
    return NextResponse.json(trade.updates);
  } catch (err) {
    console.error("[GET /api/trades/[id]/updates]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: "Failed to list updates", detail: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  const { id } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createTradeUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 422 }
    );
  }

  try {
    const update = createTradeUpdate(id, parsed.data);
    return NextResponse.json(update, { status: 201 });
  } catch (err) {
    console.error("[POST /api/trades/[id]/updates]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    if (message.includes("not found")) {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    return NextResponse.json({ error: "Failed to add update", detail: message }, { status: 500 });
  }
}
