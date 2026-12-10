import { ConvertTool } from "@/components/tools/convert-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("convert");

export default function Page() {
  return (
    <>
      <ConvertTool />
      <ToolAbout id="convert" />
    </>
  );
}
