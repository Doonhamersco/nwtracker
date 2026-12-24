import { notFound } from "next/navigation";
import { PreviewFrame } from "@/app/preview/PreviewFrame";
import { GoalsPreviewClient } from "./GoalsPreviewClient";

export const dynamic = "force-dynamic";

export default function GoalsPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <PreviewFrame note="Sample goals for layout review. Completed cards use the green light-theme treatment.">
      <GoalsPreviewClient />
    </PreviewFrame>
  );
}
