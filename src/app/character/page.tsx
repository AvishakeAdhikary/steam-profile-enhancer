import type { Metadata } from "next";
import { DesignerTool } from "@/components/tools/designer-tool";

export const metadata: Metadata = { title: "Character on background" };

export default function Page() {
  return <DesignerTool mode="character" />;
}
