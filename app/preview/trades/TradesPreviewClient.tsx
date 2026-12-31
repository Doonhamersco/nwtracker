"use client"

import { TradesClient } from "@/components/trades/TradesClient"
import { SAMPLE_TRADE_LIST } from "@/lib/trades/sample"

export function TradesPreviewClient() {
  return <TradesClient previewTrades={SAMPLE_TRADE_LIST} detailBasePath="/preview/trades" />
}
