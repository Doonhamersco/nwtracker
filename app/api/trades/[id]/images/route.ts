import { NextRequest, NextResponse } from "next/server";
import { TradeValidationError, saveTradeImage } from "@/lib/services/trades";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  const { id } = await params;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Failed to parse form data" }, { status: 400 });
  }

  const file = formData.get("file");
  const updateIdRaw = formData.get("updateId");
  const updateId = typeof updateIdRaw === "string" && updateIdRaw.trim() ? updateIdRaw.trim() : null;

  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "file field is required" }, { status: 400 });
  }

  try {
    const arrayBuffer = await file.arrayBuffer();
    const image = saveTradeImage({
      tradeId: id,
      updateId,
      displayName: file.name,
      mimeType: file.type || "application/octet-stream",
      data: Buffer.from(arrayBuffer),
    });
    return NextResponse.json(image, { status: 201 });
  } catch (err) {
    console.error("[POST /api/trades/[id]/images]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    if (message.includes("not found")) {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    if (err instanceof TradeValidationError) {
      return NextResponse.json({ error: message }, { status: 422 });
    }
    return NextResponse.json({ error: "Failed to save image", detail: message }, { status: 500 });
  }
}
