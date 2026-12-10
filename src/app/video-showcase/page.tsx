import type { Metadata } from "next";
import { SplitTool } from "@/components/tools/split-tool";

export const metadata: Metadata = { title: "Video showcase" };

export default function Page() {
  return <SplitTool kind="video" />;
}
