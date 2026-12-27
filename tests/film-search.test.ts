import { describe, expect, it, vi } from "vitest";
import {
  cleanPosterUrl,
  dedupeFilmHits,
  parseItunesMovies,
  parseTmdbMovies,
  parseWikipediaSummary,
  searchFilms,
  upgradeItunesArtwork,
  yearFromText,
  hitMatchesQuery,
} from "@/lib/films/search";

describe("poster search helpers", () => {
  it("upgrades iTunes artwork to a poster-sized URL", () => {
    expect(
      upgradeItunesArtwork(
        "https://is1-ssl.mzstatic.com/image/thumb/Video/abc/100x100bb.jpg"
      )
    ).toBe("https://is1-ssl.mzstatic.com/image/thumb/Video/abc/600x600bb.jpg");
    expect(upgradeItunesArtwork(null)).toBeNull();
  });

  it("parses iTunes feature movies and ignores other media", () => {
    const hits = parseItunesMovies({
      results: [
        {
          kind: "feature-movie",
          trackId: 1,
          trackName: "Dune: Part Two",
          releaseDate: "2024-03-01T00:00:00Z",
          artworkUrl100: "https://example.com/100x100bb.jpg",
        },
        { kind: "song", trackName: "Dune Theme", artworkUrl100: "https://example.com/song.jpg" },
      ],
    });
    expect(hits).toEqual([
      {
        id: "itunes:1",
        title: "Dune: Part Two",
        year: 2024,
        posterUrl: "https://example.com/600x600bb.jpg",
        source: "itunes",
      },
    ]);
  });

  it("parses TMDB and Wikipedia film summaries", () => {
    expect(
      parseTmdbMovies({
        results: [
          {
            id: 27205,
            title: "Inception",
            release_date: "2010-07-16",
            poster_path: "/inception.jpg",
          },
        ],
      })
    ).toEqual([
      {
        id: "tmdb:27205",
        title: "Inception",
        year: 2010,
        posterUrl: "https://image.tmdb.org/t/p/w500/inception.jpg",
        source: "tmdb",
      },
    ]);

    expect(
      parseWikipediaSummary({
        type: "standard",
        pageid: 23270459,
        title: "Inception",
        description: "2010 film by Christopher Nolan",
        originalimage: {
          source:
            "https://upload.wikimedia.org/wikipedia/en/2/2e/Inception_%282010%29_theatrical_poster.jpg?utm_source=en.wikipedia.org",
        },
      })
    ).toEqual({
      id: "wikipedia:23270459",
      title: "Inception",
      year: 2010,
      posterUrl:
        "https://upload.wikimedia.org/wikipedia/en/2/2e/Inception_%282010%29_theatrical_poster.jpg",
      source: "wikipedia",
    });

    expect(
      parseWikipediaSummary({
        title: "Inception (soundtrack)",
        description: "2010 soundtrack album by Hans Zimmer",
      })
    ).toBeNull();
  });

  it("reads years, strips poster query strings, and dedupes hits", () => {
    expect(yearFromText("2010 film by Christopher Nolan")).toBe(2010);
    expect(
      hitMatchesQuery(
        { id: "1", title: "The Drama", year: 2026, posterUrl: null, source: "wikipedia" },
        "the drama"
      )
    ).toBe(true);
    expect(
      hitMatchesQuery(
        { id: "2", title: "Comedy drama", year: null, posterUrl: null, source: "wikipedia" },
        "the drama"
      )
    ).toBe(false);
    expect(cleanPosterUrl("https://example.com/poster.jpg?utm_source=wiki")).toBe(
      "https://example.com/poster.jpg"
    );
    expect(
      dedupeFilmHits([
        { id: "a", title: "Inception", year: 2010, posterUrl: null, source: "itunes" },
        { id: "b", title: "Inception", year: 2010, posterUrl: "https://example.com/p.jpg", source: "wikipedia" },
      ])
    ).toHaveLength(1);
  });

  it("falls back from empty iTunes movie search to Wikipedia", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("itunes.apple.com") && url.includes("media=movie")) {
        return jsonResponse({ resultCount: 0, results: [] });
      }
      if (url.includes("itunes.apple.com")) {
        return jsonResponse({ resultCount: 0, results: [] });
      }
      if (url.includes("list=search")) {
        return jsonResponse({ query: { search: [{ title: "Inception" }] } });
      }
      if (url.includes("/page/summary/")) {
        return jsonResponse({
          type: "standard",
          pageid: 1,
          title: "Inception",
          description: "2010 film by Christopher Nolan",
          thumbnail: { source: "https://upload.wikimedia.org/poster.jpg" },
        });
      }
      return jsonResponse({}, 404);
    }) as unknown as typeof fetch;

    const hits = await searchFilms("inception", { fetchImpl, tmdbApiKey: null });
    expect(hits).toEqual([
      {
        id: "wikipedia:1",
        title: "Inception",
        year: 2010,
        posterUrl: "https://upload.wikimedia.org/poster.jpg",
        source: "wikipedia",
      },
    ]);
  });

  it("uses TMDB when an API key is provided", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      expect(url).toContain("api.themoviedb.org");
      expect(url).toContain("api_key=test-key");
      return jsonResponse({
        results: [{ id: 1, title: "Heat", release_date: "1995-12-15", poster_path: "/heat.jpg" }],
      });
    }) as unknown as typeof fetch;

    const hits = await searchFilms("heat", { fetchImpl, tmdbApiKey: "test-key" });
    expect(hits[0]?.title).toBe("Heat");
    expect(hits[0]?.source).toBe("tmdb");
  });
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
