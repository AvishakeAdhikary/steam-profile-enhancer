import { AvatarTool } from "@/components/tools/avatar-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("avatar");

export default function Page() {
  return (
    <>
      <AvatarTool />
      <ToolAbout id="avatar" />
    </>
  );
}
