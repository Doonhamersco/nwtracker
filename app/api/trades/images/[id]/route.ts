import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import { deleteTradeImage, getTradeImage } from "@/lib/services/trades";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  try {
    const result = getTradeImage(id);
    if (!result) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    const { row, absolutePath } = result;
    if (!fs.existsSync(absolutePath)) {
      return NextResponse.json({ error: "Image not found on disk" }, { status: 404 });
    }

    const fileBuffer = fs.readFileSync(absolutePath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": row.mimeType,
        "Content-Disposition": `inline; filename="${row.displayName.replace(/"/g, "")}"`,
        "Content-Length": String(fileBuffer.length),
      },
    });
  } catch (err) {
    console.error("[GET /api/trades/images/[id]]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: "Failed to serve image", detail: message }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  try {
    deleteTradeImage(id);
    return new NextResponse(null, { status: 204 });
  } catch (err) {
    console.error("[DELETE /api/trades/images/[id]]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    if (message.includes("not found")) {
      return NextResponse.json({ error: message }, { status: 404 });
    }
    return NextResponse.json({ error: "Failed to delete image", detail: message }, { status: 500 });
  }
}
