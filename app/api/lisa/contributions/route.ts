import { NextRequest, NextResponse } from "next/server";
import { addLisaContribution, LisaError } from "@/lib/services/lisa";
import { createLisaContributionSchema } from "@/lib/validators/lisa";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createLisaContributionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 422 }
    );
  }

  try {
    return NextResponse.json(addLisaContribution(parsed.data), { status: 201 });
  } catch (err) {
    console.error("[POST /api/lisa/contributions]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    if (err instanceof LisaError) {
      return NextResponse.json({ error: message }, { status: 422 });
    }
    return NextResponse.json(
      { error: "Failed to log LISA contribution", detail: message },
      { status: 500 }
    );
  }
}
