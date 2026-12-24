import { NextRequest, NextResponse } from "next/server";
import {
  deleteLisaContribution,
  LisaError,
  updateLisaContribution,
} from "@/lib/services/lisa";
import { updateLisaContributionSchema } from "@/lib/validators/lisa";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateLisaContributionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 422 }
    );
  }

  try {
    return NextResponse.json(updateLisaContribution(id, parsed.data));
  } catch (err) {
    console.error("[PATCH /api/lisa/contributions/[id]]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    if (err instanceof LisaError) {
      return NextResponse.json({ error: message }, { status: 422 });
    }
    return NextResponse.json(
      { error: "Failed to update contribution", detail: message },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  try {
    return NextResponse.json(deleteLisaContribution(id));
  } catch (err) {
    console.error("[DELETE /api/lisa/contributions/[id]]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    if (err instanceof LisaError) {
      return NextResponse.json({ error: message }, { status: 422 });
    }
    return NextResponse.json(
      { error: "Failed to delete contribution", detail: message },
      { status: 500 }
    );
  }
}
