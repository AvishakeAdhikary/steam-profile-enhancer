import type { Metadata } from "next";
import { OptimizerTool } from "@/components/tools/optimizer-tool";

export const metadata: Metadata = { title: "GIF optimizer" };

export default function Page() {
  return <OptimizerTool />;
}
