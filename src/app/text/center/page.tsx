import { CenterTool } from "@/components/tools/text-tools";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("center");

export default function Page() {
  return (
    <>
      <CenterTool />
      <ToolAbout id="center" />
    </>
  );
}
