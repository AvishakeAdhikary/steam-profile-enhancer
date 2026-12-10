import type { Metadata } from "next";
import { WorkshopTool } from "@/components/tools/workshop-tool";

export const metadata: Metadata = { title: "Workshop showcase" };

export default function Page() {
  return <WorkshopTool />;
}
