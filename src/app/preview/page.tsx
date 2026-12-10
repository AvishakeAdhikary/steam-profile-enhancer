import { PreviewTool } from "@/components/tools/preview-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("preview");

export default function Page() {
  return (
    <>
      <PreviewTool />
      <ToolAbout id="preview" />
    </>
  );
}
