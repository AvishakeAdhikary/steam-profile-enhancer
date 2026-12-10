import type { Metadata } from "next";
import { SettingsTool } from "@/components/tools/settings-tool";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return <SettingsTool />;
}
