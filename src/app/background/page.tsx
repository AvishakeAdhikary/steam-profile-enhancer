import { BackgroundTool } from "@/components/tools/background-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("background");

export default function Page() {
  return (
    <>
      <BackgroundTool />
      <ToolAbout id="background" />
    </>
  );
}
