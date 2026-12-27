import { notFound } from "next/navigation"
import { PreviewFrame } from "@/app/preview/PreviewFrame"
import { FilmsPreviewClient } from "./FilmsPreviewClient"

export const dynamic = "force-dynamic"

export default function FilmsPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound()

  return (
    <PreviewFrame note="Sample film diary for layout review.">
      <FilmsPreviewClient />
    </PreviewFrame>
  )
}
