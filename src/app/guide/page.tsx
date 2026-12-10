import type { Metadata } from "next";
import { GuideTool } from "@/components/tools/guide-tool";

export const metadata: Metadata = { title: "Upload guide" };

export default function Page() {
  return <GuideTool />;
}
