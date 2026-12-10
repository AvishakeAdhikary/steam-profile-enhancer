import { GuideEditorTool } from "@/components/tools/text-tools";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("guide-editor");

export default function Page() {
  return (
    <>
      <GuideEditorTool />
      <ToolAbout id="guide-editor" />
    </>
  );
}
