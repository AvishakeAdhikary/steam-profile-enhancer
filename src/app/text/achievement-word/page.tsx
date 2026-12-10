import { AchievementWordTool } from "@/components/tools/achievement-word-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("achievement-word");

export default function Page() {
  return (
    <>
      <AchievementWordTool />
      <ToolAbout id="achievement-word" />
    </>
  );
}
