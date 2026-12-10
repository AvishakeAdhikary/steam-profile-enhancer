import type { Metadata } from "next";
import { SplitTool } from "@/components/tools/split-tool";

export const metadata: Metadata = { title: "Featured showcase" };

export default function Page() {
  return <SplitTool kind="featured" />;
}
