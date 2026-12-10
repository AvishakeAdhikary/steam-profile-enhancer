import { KitTool } from "@/components/tools/kit-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("kit");

export default function Page() {
  return (
    <>
      <KitTool />
      <ToolAbout id="kit" />
    </>
  );
}
