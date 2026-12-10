import { OptimizerTool } from "@/components/tools/optimizer-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("optimizer");

export default function Page() {
  return (
    <>
      <OptimizerTool />
      <ToolAbout id="optimizer" />
    </>
  );
}
