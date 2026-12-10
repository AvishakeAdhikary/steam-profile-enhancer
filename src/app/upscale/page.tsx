import { UpscaleTool } from "@/components/tools/upscale-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("upscale");

export default function Page() {
  return (
    <>
      <UpscaleTool />
      <ToolAbout id="upscale" />
    </>
  );
}
