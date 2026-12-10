import type { Metadata } from "next";
import { AchievementWordTool } from "@/components/tools/achievement-word-tool";

export const metadata: Metadata = { title: "Achievement word" };

export default function Page() {
  return <AchievementWordTool />;
}
