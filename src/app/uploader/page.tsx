import { UploaderTool } from "@/components/tools/uploader-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("uploader");

export default function Page() {
  return (
    <>
      <UploaderTool />
      <ToolAbout id="uploader" />
    </>
  );
}
