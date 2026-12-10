import { SplitTool } from "@/components/tools/split-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("screenshot");

export default function Page() {
  return (
    <>
      <SplitTool kind="screenshot" />
      <ToolAbout id="screenshot" />
    </>
  );
}
