import { InfoBoxTool } from "@/components/tools/text-tools";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("info-box");

export default function Page() {
  return (
    <>
      <InfoBoxTool />
      <ToolAbout id="info-box" />
    </>
  );
}
