import { notFound } from "next/navigation"
import { TradeDetailClient } from "@/components/trades/TradeDetailClient"
import { getTradeById } from "@/lib/services/trades"

export const metadata = {
  title: "Trade — nwTracker",
}

export default async function TradeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const trade = getTradeById(id)
  if (!trade) notFound()
  return <TradeDetailClient initialTrade={trade} />
}
