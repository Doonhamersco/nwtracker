import { NextRequest, NextResponse } from "next/server";
import {
  getOrCreateFeedToken,
  regenerateFeedToken,
} from "@/lib/services/subscriptions-feed";

export const dynamic = "force-dynamic";

function feedUrl(req: NextRequest, token: string): string {
  const url = req.nextUrl.clone();
  url.pathname = "/api/subscriptions/feed";
  url.search = "";
  url.searchParams.set("token", token);
  return url.toString();
}

export async function GET(req: NextRequest) {
  try {
    const token = getOrCreateFeedToken();
    return NextResponse.json({ token, url: feedUrl(req, token) });
  } catch (err) {
    console.error("[GET /api/subscriptions/feed-access]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to load feed access", detail: message },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = regenerateFeedToken();
    return NextResponse.json({ token, url: feedUrl(req, token) });
  } catch (err) {
    console.error("[POST /api/subscriptions/feed-access]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json(
      { error: "Failed to regenerate feed token", detail: message },
      { status: 500 }
    );
  }
}
