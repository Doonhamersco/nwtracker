import { notFound } from "next/navigation";
import Link from "next/link";
import { PreviewFrame } from "@/app/preview/PreviewFrame";
import { CheckinFormClient } from "@/components/checkin/CheckinFormClient";

export const dynamic = "force-dynamic";

/** Dev-only Monthly Check-in layout with Cash, ISA sections, and Crypto. */
export default function CheckinPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <PreviewFrame note="Monthly Check-in preview — sample balances, not your data">
      <div className="max-w-3xl">
        <div className="mb-8">
          <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="font-display text-3xl font-medium tracking-tight text-text">
              Monthly Check-in
            </h1>
            <Link href="/dashboard" className="text-sm text-muted hover:text-text transition-colors">
              ← Dashboard
            </Link>
          </div>
          <p className="text-sm text-muted">
            Last snapshot: 27 November 2026 · 4 accounts
          </p>
        </div>
        <CheckinFormClient
          draft={{
            lastSnapshotId: "snap-preview",
            lastSnapshotDate: "2026-11-27T12:00:00.000Z",
            liveRates: { GBP: 1, USD: 0.79 },
            metrics: [],
            accounts: [
              {
                accountId: "chase",
                accountName: "Chase Bank Account",
                accountType: "ASSET",
                category: "CASH",
                currencyCode: "GBP",
                coingeckoId: null,
                lastValueNative: 1848,
                currentFxRateToGbp: 1,
                rateSource: "manual",
                previewValueGbp: 1848,
                isCarriedForward: true,
              },
              {
                accountId: "hl",
                accountName: "Hargreaves and Lansdown",
                accountType: "ASSET",
                category: "ISA",
                currencyCode: "GBP",
                coingeckoId: null,
                lastValueNative: 1043,
                currentFxRateToGbp: 1,
                rateSource: "manual",
                previewValueGbp: 1043,
                isCarriedForward: true,
              },
              {
                accountId: "crypto",
                accountName: "Crypto",
                accountType: "ASSET",
                category: "CRYPTO",
                currencyCode: "USD",
                coingeckoId: null,
                lastValueNative: 710,
                currentFxRateToGbp: 0.79,
                rateSource: "frankfurter",
                previewValueGbp: 559,
                isCarriedForward: true,
              },
            ],
          }}
        />
      </div>
    </PreviewFrame>
  );
}
