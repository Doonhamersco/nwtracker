import type { Trade, TradeImage, TradeListItem, TradeStats, TradeUpdate } from "@/lib/services/trades"

export type { Trade, TradeImage, TradeListItem, TradeStats, TradeUpdate }

export type TradeFilter = "all" | "open" | "closed" | "watching"
export type TradeKindFilter = "all" | "real" | "hypothetical"
