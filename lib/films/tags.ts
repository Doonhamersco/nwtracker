export function normalizeTag(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function parseTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return uniqueTags(parsed.filter((item): item is string => typeof item === "string"));
  } catch {
    return [];
  }
}

export function serializeTags(tags: string[] | undefined): string {
  return JSON.stringify(uniqueTags(tags ?? []));
}

export function uniqueTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of tags) {
    const normalized = normalizeTag(tag);
    if (!normalized) continue;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(normalized);
  }
  return result;
}

export function filmHasTag(tags: string[], tag: string): boolean {
  const needle = normalizeTag(tag).toLowerCase();
  if (!needle) return true;
  return tags.some((item) => item.toLowerCase() === needle);
}
