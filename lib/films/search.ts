export interface FilmSearchHit {
  id: string;
  title: string;
  year: number | null;
  posterUrl: string | null;
  source: "tmdb" | "itunes" | "wikipedia";
}

interface SearchOptions {
  fetchImpl?: typeof fetch;
  tmdbApiKey?: string | null;
}

const USER_AGENT = "nwtracker/1.0 (https://nwtracker.fly.dev; film diary search)";

export function upgradeItunesArtwork(url: string | null | undefined, size = 600): string | null {
  if (!url) return null;
  return url.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/i, `/${size}x${size}bb.$1`);
}

export function yearFromText(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /\b(18|19|20)\d{2}\b/.exec(value);
  if (!match) return null;
  return Number(match[0]);
}

export function cleanPosterUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    parsed.search = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return url;
  }
}

export function parseItunesMovies(payload: unknown): FilmSearchHit[] {
  if (!payload || typeof payload !== "object") return [];
  const results = (payload as { results?: unknown }).results;
  if (!Array.isArray(results)) return [];

  const hits: FilmSearchHit[] = [];
  for (const item of results) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (row.kind !== "feature-movie") continue;
    const title = typeof row.trackName === "string" ? row.trackName.trim() : "";
    if (!title) continue;
    const year =
      typeof row.releaseDate === "string" ? yearFromText(row.releaseDate.slice(0, 4)) : null;
    const artwork =
      typeof row.artworkUrl100 === "string"
        ? row.artworkUrl100
        : typeof row.artworkUrl60 === "string"
          ? row.artworkUrl60
          : null;
    hits.push({
      id: `itunes:${String(row.trackId ?? title)}`,
      title,
      year,
      posterUrl: upgradeItunesArtwork(artwork),
      source: "itunes",
    });
  }
  return hits;
}

export function parseTmdbMovies(payload: unknown): FilmSearchHit[] {
  if (!payload || typeof payload !== "object") return [];
  const results = (payload as { results?: unknown }).results;
  if (!Array.isArray(results)) return [];

  const hits: FilmSearchHit[] = [];
  for (const item of results) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const title = typeof row.title === "string" ? row.title.trim() : "";
    if (!title) continue;
    const year = typeof row.release_date === "string" ? yearFromText(row.release_date) : null;
    const posterPath = typeof row.poster_path === "string" ? row.poster_path : null;
    hits.push({
      id: `tmdb:${String(row.id ?? title)}`,
      title,
      year,
      posterUrl: posterPath ? `https://image.tmdb.org/t/p/w500${posterPath}` : null,
      source: "tmdb",
    });
  }
  return hits;
}

export function looksLikeFilmPage(title: string, description: string | null | undefined): boolean {
  const desc = (description ?? "").toLowerCase();
  const name = title.toLowerCase();
  if (/\b(soundtrack|album|song|disambiguation|festival|registry)\b/.test(`${name} ${desc}`)) {
    return false;
  }
  return /\bfilm\b|\bmovie\b/.test(desc) || /\(\d{4} film\)|\(film\)/.test(name);
}

export function parseWikipediaSummary(payload: unknown): FilmSearchHit | null {
  if (!payload || typeof payload !== "object") return null;
  const row = payload as Record<string, unknown>;
  if (row.type === "disambiguation") return null;
  const title = typeof row.title === "string" ? row.title.trim() : "";
  if (!title) return null;
  const description = typeof row.description === "string" ? row.description : "";
  if (!looksLikeFilmPage(title, description)) return null;

  const image =
    imageSource(row.originalimage) ?? imageSource(row.thumbnail) ?? null;
  const extract = typeof row.extract === "string" ? row.extract : "";
  const year = yearFromText(description) ?? yearFromText(extract) ?? yearFromText(title);
  const displayTitle = title.replace(/\s+\(\d{4} film\)$/i, "").replace(/\s+\(film\)$/i, "");

  return {
    id: `wikipedia:${String(row.pageid ?? title)}`,
    title: displayTitle,
    year,
    posterUrl: cleanPosterUrl(image),
    source: "wikipedia",
  };
}

export function dedupeFilmHits(hits: FilmSearchHit[]): FilmSearchHit[] {
  const seen = new Set<string>();
  const result: FilmSearchHit[] = [];
  for (const hit of hits) {
    const key = `${hit.title.toLowerCase()}::${hit.year ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(hit);
  }
  return result;
}

export async function searchFilms(
  query: string,
  options: SearchOptions = {}
): Promise<FilmSearchHit[]> {
  const term = query.trim();
  if (term.length < 2) return [];

  const fetchImpl = options.fetchImpl ?? fetch;
  const tmdbApiKey = options.tmdbApiKey ?? process.env.TMDB_API_KEY ?? null;

  if (tmdbApiKey) {
    const tmdb = await searchTmdb(term, tmdbApiKey, fetchImpl);
    if (tmdb.length > 0) return tmdb.slice(0, 12);
  }

  const [itunes, wikipedia] = await Promise.all([
    searchItunes(term, fetchImpl),
    searchWikipedia(term, fetchImpl),
  ]);

  return dedupeFilmHits([...itunes, ...wikipedia])
    .filter((hit) => hitMatchesQuery(hit, term))
    .slice(0, 12);
}

export function hitMatchesQuery(hit: FilmSearchHit, query: string): boolean {
  const needle = normalizeSearchText(query);
  if (!needle) return true;
  return normalizeSearchText(hit.title).includes(needle);
}

function normalizeSearchText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

async function searchTmdb(
  term: string,
  apiKey: string,
  fetchImpl: typeof fetch
): Promise<FilmSearchHit[]> {
  const url = new URL("https://api.themoviedb.org/3/search/movie");
  url.searchParams.set("query", term);
  url.searchParams.set("include_adult", "false");
  url.searchParams.set("api_key", apiKey);
  const payload = await readJson(fetchImpl, url.toString());
  return parseTmdbMovies(payload);
}

async function searchItunes(term: string, fetchImpl: typeof fetch): Promise<FilmSearchHit[]> {
  const movieUrl = itunesSearchUrl(term, "movie");
  const movieHits = parseItunesMovies(await readJson(fetchImpl, movieUrl));
  if (movieHits.length > 0) return movieHits;

  const allUrl = itunesSearchUrl(term, "all");
  return parseItunesMovies(await readJson(fetchImpl, allUrl)).filter((hit) =>
    hit.title.toLowerCase().includes(term.toLowerCase())
  );
}

function itunesSearchUrl(term: string, media: "movie" | "all"): string {
  const url = new URL("https://itunes.apple.com/search");
  url.searchParams.set("term", term);
  url.searchParams.set("media", media);
  if (media === "movie") url.searchParams.set("entity", "movie");
  url.searchParams.set("limit", "15");
  return url.toString();
}

async function searchWikipedia(term: string, fetchImpl: typeof fetch): Promise<FilmSearchHit[]> {
  const searchUrl = new URL("https://en.wikipedia.org/w/api.php");
  searchUrl.searchParams.set("action", "query");
  searchUrl.searchParams.set("list", "search");
  searchUrl.searchParams.set("srsearch", `${term} film`);
  searchUrl.searchParams.set("srlimit", "8");
  searchUrl.searchParams.set("format", "json");

  const payload = await readJson(fetchImpl, searchUrl.toString());
  const titles = wikipediaTitles(payload);
  const summaries = await Promise.all(
    titles.map(async (title) => {
      const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
      return parseWikipediaSummary(await readJson(fetchImpl, summaryUrl));
    })
  );
  return summaries.filter((hit): hit is FilmSearchHit => hit != null);
}

function wikipediaTitles(payload: unknown): string[] {
  if (!payload || typeof payload !== "object") return [];
  const search = (payload as { query?: { search?: unknown } }).query?.search;
  if (!Array.isArray(search)) return [];
  return search
    .map((item) => (item && typeof item === "object" ? (item as { title?: unknown }).title : null))
    .filter((title): title is string => typeof title === "string" && title.length > 0);
}

function imageSource(value: unknown): string | null {
  if (!value || typeof value !== "object") return null;
  const source = (value as { source?: unknown }).source;
  return typeof source === "string" ? source : null;
}

async function readJson(fetchImpl: typeof fetch, url: string): Promise<unknown> {
  try {
    const response = await fetchImpl(url, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}
