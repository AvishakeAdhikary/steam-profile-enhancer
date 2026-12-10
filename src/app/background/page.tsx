import type { Metadata } from "next";
import { BackgroundTool } from "@/components/tools/background-tool";

export const metadata: Metadata = { title: "Background cutter" };

export default function Page() {
  return <BackgroundTool />;
}
