import { AboutTool } from "@/components/tools/text-tools";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("about");

export default function Page() {
  return (
    <>
      <AboutTool />
      <ToolAbout id="about" />
    </>
  );
}
