import { HexFixTool } from "@/components/tools/hexfix-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("hexfix");

export default function Page() {
  return (
    <>
      <HexFixTool />
      <ToolAbout id="hexfix" />
    </>
  );
}
