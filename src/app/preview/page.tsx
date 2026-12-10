import type { Metadata } from "next";
import { PreviewTool } from "@/components/tools/preview-tool";

export const metadata: Metadata = { title: "Profile preview" };

export default function Page() {
  return <PreviewTool />;
}
