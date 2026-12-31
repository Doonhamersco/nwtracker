import { NextRequest, NextResponse } from "next/server";
import { deleteTradeUpdate, updateTradeUpdate } from "@/lib/services/trades";
import { updateTradeUpdateSchema } from "@/lib/validators/trades";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string; updateId: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const { id, updateId } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateTradeUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 422 }
    );
  }

  try {
    const update = updateTradeUpdate(id, updateId, parsed.data);
    return NextResponse.json(update);
  } catch (err) {
    console.error("[PATCH /api/trades/[id]/updates/[updateId]]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    if (message.includes("not found")) {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    return NextResponse.json({ error: "Failed to update journal entry", detail: message }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  const { id, updateId } = await params;
  try {
    deleteTradeUpdate(id, updateId);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    console.error("[DELETE /api/trades/[id]/updates/[updateId]]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    if (message.includes("not found")) {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    return NextResponse.json({ error: "Failed to delete journal entry", detail: message }, { status: 500 });
  }
}
