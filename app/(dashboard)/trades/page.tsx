import { TradesClient } from "@/components/trades/TradesClient"
import { listTrades, tradeStats } from "@/lib/services/trades"

export const metadata = {
  title: "Trades — nwTracker",
}

export default function TradesPage() {
  return <TradesClient initialTrades={listTrades()} initialStats={tradeStats()} />
}
