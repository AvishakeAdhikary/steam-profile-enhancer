import { NameTool } from "@/components/tools/text-tools";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("name");

export default function Page() {
  return (
    <>
      <NameTool />
      <ToolAbout id="name" />
    </>
  );
}
