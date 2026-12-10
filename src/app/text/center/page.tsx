import type { Metadata } from "next";
import { CenterTool } from "@/components/tools/text-tools";

export const metadata: Metadata = { title: "Center text" };

export default function Page() {
  return <CenterTool />;
}
