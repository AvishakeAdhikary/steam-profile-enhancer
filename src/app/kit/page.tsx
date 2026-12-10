import type { Metadata } from "next";
import { KitTool } from "@/components/tools/kit-tool";

export const metadata: Metadata = { title: "Profile kit" };

export default function Page() {
  return <KitTool />;
}
