import { notFound } from "next/navigation";
import { PreviewFrame } from "@/app/preview/PreviewFrame";
import { GoalsPreviewClient } from "./GoalsPreviewClient";

export const dynamic = "force-dynamic";

export default function GoalsPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <PreviewFrame note="Sample goals for layout review. Closed cards use green, orange, or red according to the recorded outcome.">
      <GoalsPreviewClient />
    </PreviewFrame>
  );
}
