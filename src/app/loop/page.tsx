import type { Metadata } from "next";
import { LoopTool } from "@/components/tools/loop-tool";

export const metadata: Metadata = { title: "Seamless loop" };

export default function Page() {
  return <LoopTool />;
}
