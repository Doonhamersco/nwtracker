import { notFound } from "next/navigation"
import { PreviewFrame } from "@/app/preview/PreviewFrame"
import { TradesPreviewClient } from "./TradesPreviewClient"

export const dynamic = "force-dynamic"

export default function TradesPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound()

  return (
    <PreviewFrame note="Sample trade journal for layout review.">
      <TradesPreviewClient />
    </PreviewFrame>
  )
}
