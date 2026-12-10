import type { Metadata } from "next";
import { GuideCoverTool } from "@/components/tools/guide-cover-tool";

export const metadata: Metadata = { title: "Guide cover" };

export default function Page() {
  return <GuideCoverTool />;
}
