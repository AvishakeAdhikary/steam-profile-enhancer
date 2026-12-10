import { WorkshopTool } from "@/components/tools/workshop-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("workshop");

export default function Page() {
  return (
    <>
      <WorkshopTool />
      <ToolAbout id="workshop" />
    </>
  );
}
