import { RemoveBgTool } from "@/components/tools/remove-bg-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("remove-bg");

export default function Page() {
  return (
    <>
      <RemoveBgTool />
      <ToolAbout id="remove-bg" />
    </>
  );
}
