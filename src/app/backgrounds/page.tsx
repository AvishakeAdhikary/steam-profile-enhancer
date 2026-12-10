import { BackgroundsTool } from "@/components/tools/backgrounds-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("backgrounds");

export default function Page() {
  return (
    <>
      <BackgroundsTool />
      <ToolAbout id="backgrounds" />
    </>
  );
}
