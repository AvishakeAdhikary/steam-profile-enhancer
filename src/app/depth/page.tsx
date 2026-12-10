import { DepthTool } from "@/components/tools/depth-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("depth");

export default function Page() {
  return (
    <>
      <DepthTool />
      <ToolAbout id="depth" />
    </>
  );
}
