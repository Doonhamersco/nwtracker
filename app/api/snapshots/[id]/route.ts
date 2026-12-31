import { NextRequest, NextResponse } from "next/server";
import {
  getSnapshotById,
  SnapshotNotFoundError,
  SnapshotUpdateError,
  updateSnapshot,
} from "@/lib/services/checkin";
import { updateSnapshotSchema } from "@/lib/validators/checkin";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  try {
    const data = getSnapshotById(id);
    if (!data) {
      return NextResponse.json({ error: "Snapshot not found" }, { status: 404 });
    }
    return NextResponse.json(data);
  } catch (err) {
    console.error(`[GET /api/snapshots/${id}]`, err);
    return NextResponse.json(
      { error: "Failed to fetch snapshot" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = updateSnapshotSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 422 }
    );
  }

  try {
    const data = updateSnapshot(id, parsed.data);
    return NextResponse.json(data);
  } catch (err) {
    console.error(`[PATCH /api/snapshots/${id}]`, err);
    if (err instanceof SnapshotNotFoundError) {
      return NextResponse.json({ error: "Snapshot not found" }, { status: 404 });
    }
    if (err instanceof SnapshotUpdateError) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to update snapshot", detail: message },
      { status: 500 }
    );
  }
}
