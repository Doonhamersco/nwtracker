import { notFound } from "next/navigation";
import PlanClient from "@/components/plan/PlanClient";
import { PreviewFrame } from "@/app/preview/PreviewFrame";
import {
  defaultAssumptions,
  plannedPathFromZero,
  projectCareer,
} from "@/lib/engine/career-projection";

export const dynamic = "force-dynamic";

export default function PlanPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  const assumptions = defaultAssumptions();
  const actuals = {
    isaGbp: 0,
    sippGbp: 0,
    isaHistory: [],
    sippHistory: [],
  };
  const payload = {
    assumptions,
    actuals,
    projection: projectCareer(assumptions, { isaGbp: 0, sippGbp: 0 }),
    planned: plannedPathFromZero(assumptions),
  };

  return (
    <PreviewFrame note="Default Police Scotland take-home and career plan for layout review.">
      <PlanClient initialPayload={payload} />
    </PreviewFrame>
  );
}
