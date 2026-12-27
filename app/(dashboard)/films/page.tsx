import { FilmsClient } from "@/components/films/FilmsClient"
import { filmStats, listFilmLogs, listFilmTags } from "@/lib/services/films"

export const metadata = {
  title: "Films — nwTracker",
}

export default function FilmsPage() {
  return (
    <FilmsClient
      initialFilms={listFilmLogs()}
      initialTags={listFilmTags()}
      initialStats={filmStats()}
    />
  )
}
