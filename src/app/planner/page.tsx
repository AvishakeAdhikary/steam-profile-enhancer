import { PlannerTool } from "@/components/tools/planner-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("planner");

export default function Page() {
  return (
    <>
      <PlannerTool />
      <ToolAbout id="planner" />
    </>
  );
}
