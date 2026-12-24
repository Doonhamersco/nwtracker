import { NextRequest, NextResponse } from "next/server";
import { feedCorsHeaders } from "@/lib/auth/feed-cors";
import {
  extractFeedToken,
  feedForToken,
} from "@/lib/services/subscriptions-feed";

export const dynamic = "force-dynamic";

function withCors(req: NextRequest, body: unknown, status: number) {
  return NextResponse.json(body, {
    status,
    headers: feedCorsHeaders(req.headers.get("origin")),
  });
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: feedCorsHeaders(req.headers.get("origin")),
  });
}

export async function GET(req: NextRequest) {
  const token = extractFeedToken({
    authorization: req.headers.get("authorization"),
    queryToken: req.nextUrl.searchParams.get("token"),
  });

  if (!token) {
    return withCors(req, { error: "Unauthorized" }, 401);
  }

  try {
    const feed = feedForToken(token);
    if (!feed) {
      return withCors(req, { error: "Unauthorized" }, 401);
    }
    return withCors(req, feed, 200);
  } catch (err) {
    console.error("[GET /api/subscriptions/feed]", err);
    const message = err instanceof Error ? err.message : "Unknown error";
    return withCors(
      req,
      { error: "Failed to load subscriptions feed", detail: message },
      500
    );
  }
}
