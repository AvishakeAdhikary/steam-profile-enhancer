import { ConnectTool } from "@/components/tools/connect-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("connect");

export default function Page() {
  return (
    <>
      <ConnectTool />
      <ToolAbout id="connect" />
    </>
  );
}
