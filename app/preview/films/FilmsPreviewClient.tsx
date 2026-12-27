"use client"

import { FilmsClient } from "@/components/films/FilmsClient"
import { SAMPLE_FILMS, SAMPLE_SEARCH_HITS } from "@/lib/films/sample"

export function FilmsPreviewClient() {
  return <FilmsClient previewFilms={SAMPLE_FILMS} previewSearch={SAMPLE_SEARCH_HITS} />
}
