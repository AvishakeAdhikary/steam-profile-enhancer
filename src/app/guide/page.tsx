import { GuideTool } from "@/components/tools/guide-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("guide");

export default function Page() {
  return (
    <>
      <GuideTool />
      <ToolAbout id="guide" />
    </>
  );
}
