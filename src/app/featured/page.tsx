import { SplitTool } from "@/components/tools/split-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("featured");

export default function Page() {
  return (
    <>
      <SplitTool kind="featured" />
      <ToolAbout id="featured" />
    </>
  );
}
