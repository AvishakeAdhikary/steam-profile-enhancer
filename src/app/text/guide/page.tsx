import type { Metadata } from "next";
import { GuideEditorTool } from "@/components/tools/text-tools";

export const metadata: Metadata = { title: "Guide editor" };

export default function Page() {
  return <GuideEditorTool />;
}
