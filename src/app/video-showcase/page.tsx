import { SplitTool } from "@/components/tools/split-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("video-showcase");

export default function Page() {
  return (
    <>
      <SplitTool kind="video" />
      <ToolAbout id="video-showcase" />
    </>
  );
}
