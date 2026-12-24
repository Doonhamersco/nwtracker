import PlanClient from "@/components/plan/PlanClient"
import { getPlan } from "@/lib/services/career-plan"

export default function PlanPage() {
  return <PlanClient initialPayload={getPlan()} />
}
