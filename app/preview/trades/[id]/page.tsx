import { notFound } from "next/navigation"
import { PreviewFrame } from "@/app/preview/PreviewFrame"
import { TradeDetailClient } from "@/components/trades/TradeDetailClient"
import { sampleTradeById } from "@/lib/trades/sample"

export const dynamic = "force-dynamic"

export default async function TradeDetailPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  if (process.env.NODE_ENV === "production") notFound()
  const { id } = await params
  const trade = sampleTradeById(id)
  if (!trade) notFound()

  return (
    <PreviewFrame note="Sample trade detail and journal timeline for layout review.">
      <TradeDetailClient initialTrade={trade} preview backHref="/preview/trades" />
    </PreviewFrame>
  )
}
