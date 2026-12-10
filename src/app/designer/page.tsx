import type { Metadata } from "next";
import { DesignerTool } from "@/components/tools/designer-tool";

export const metadata: Metadata = { title: "Profile designer" };

export default function Page() {
  return <DesignerTool />;
}
