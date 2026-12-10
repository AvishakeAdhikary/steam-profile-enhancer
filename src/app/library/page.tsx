import { LibraryTool } from "@/components/tools/library-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("library");

export default function Page() {
  return (
    <>
      <LibraryTool />
      <ToolAbout id="library" />
    </>
  );
}
