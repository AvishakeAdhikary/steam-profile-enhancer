import { SplitTool } from "@/components/tools/split-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("artwork");

export default function Page() {
  return (
    <>
      <SplitTool kind="artwork" />
      <ToolAbout id="artwork" />
    </>
  );
}
