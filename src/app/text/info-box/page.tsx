import type { Metadata } from "next";
import { InfoBoxTool } from "@/components/tools/text-tools";

export const metadata: Metadata = { title: "Custom info box" };

export default function Page() {
  return <InfoBoxTool />;
}
