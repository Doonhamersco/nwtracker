const SUBSCRIPTIONS_APP_ORIGIN = "https://subscriptions-calendar-226c.apps.grok.bot";

const LOCAL_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

export function isAllowedFeedOrigin(origin: string | null | undefined): boolean {
  if (!origin) return false;
  if (origin === SUBSCRIPTIONS_APP_ORIGIN) return true;
  return LOCAL_ORIGIN_RE.test(origin);
}

export function feedCorsHeaders(origin: string | null | undefined): HeadersInit {
  const headers: Record<string, string> = {
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
  };
  if (isAllowedFeedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin as string;
  }
  return headers;
}
