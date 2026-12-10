import type { Metadata } from "next";
import { PlannerTool } from "@/components/tools/planner-tool";

export const metadata: Metadata = { title: "Level & points planner" };

export default function Page() {
  return <PlannerTool />;
}
