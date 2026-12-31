import { NextRequest, NextResponse } from "next/server";
import { getLisaTracker, LisaError, updateLisaSettings } from "@/lib/services/lisa";
import { updateLisaSettingsSchema } from "@/lib/validators/lisa";

export async function GET() {
  try {
    return NextResponse.json(getLisaTracker());
  } catch (err) {
    console.error("[GET /api/lisa]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to load LISA tracker", detail: message },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateLisaSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 422 }
    );
  }

  try {
    return NextResponse.json(updateLisaSettings(parsed.data));
  } catch (err) {
    console.error("[PATCH /api/lisa]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    if (err instanceof LisaError) {
      return NextResponse.json({ error: message }, { status: 422 });
    }
    return NextResponse.json(
      { error: "Failed to update LISA settings", detail: message },
      { status: 500 }
    );
  }
}
