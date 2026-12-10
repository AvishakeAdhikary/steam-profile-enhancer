import { LoopTool } from "@/components/tools/loop-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("loop");

export default function Page() {
  return (
    <>
      <LoopTool />
      <ToolAbout id="loop" />
    </>
  );
}
