import { GuideCoverTool } from "@/components/tools/guide-cover-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("guide-cover");

export default function Page() {
  return (
    <>
      <GuideCoverTool />
      <ToolAbout id="guide-cover" />
    </>
  );
}
