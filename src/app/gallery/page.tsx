import { GalleryTool } from "@/components/tools/gallery-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("gallery");

export default function Page() {
  return (
    <>
      <GalleryTool />
      <ToolAbout id="gallery" />
    </>
  );
}
