import { NextRequest, NextResponse } from "next/server";
import {
  createFilmLog,
  filmStats,
  listFilmLogs,
  listFilmTags,
} from "@/lib/services/films";
import { createFilmSchema } from "@/lib/validators/films";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams;
    const films = listFilmLogs({
      tag: params.get("tag"),
      q: params.get("q"),
      sort: params.get("sort"),
      liked: params.get("liked") === "1",
      reviewed: params.get("reviewed") === "1",
    });
    return NextResponse.json({
      films,
      tags: listFilmTags(),
      stats: filmStats(),
    });
  } catch (err) {
    console.error("[GET /api/films]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: "Failed to list films", detail: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = createFilmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 422 }
    );
  }

  try {
    const film = createFilmLog(parsed.data);
    return NextResponse.json(film, { status: 201 });
  } catch (err) {
    console.error("[POST /api/films]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: "Failed to log film", detail: message }, { status: 500 });
  }
}
