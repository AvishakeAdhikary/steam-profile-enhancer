import { ArtTool } from "@/components/tools/text-tools";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("text-art");

export default function Page() {
  return (
    <>
      <ArtTool />
      <ToolAbout id="text-art" />
    </>
  );
}
