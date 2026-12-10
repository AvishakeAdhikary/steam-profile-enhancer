import { SettingsTool } from "@/components/tools/settings-tool";
import { toolMetadata } from "@/lib/seo";
import { ToolAbout } from "@/components/seo/tool-about";

export const metadata = toolMetadata("settings");

export default function Page() {
  return (
    <>
      <SettingsTool />
      <ToolAbout id="settings" />
    </>
  );
}
