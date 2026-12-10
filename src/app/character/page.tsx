import { DesignerTool } from "@/components/tools/designer-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("character");

export default function Page() {
  return (
    <>
      <DesignerTool mode="character" />
      <ToolAbout id="character" />
    </>
  );
}
