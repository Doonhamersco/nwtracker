import { NextRequest, NextResponse } from "next/server";
import { searchFilms } from "@/lib/films/search";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const results = await searchFilms(query);
    return NextResponse.json({ results });
  } catch (err) {
    console.error("[GET /api/films/search]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to search films", detail: message },
      { status: 500 }
    );
  }
}
