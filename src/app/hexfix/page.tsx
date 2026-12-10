import type { Metadata } from "next";
import { HexFixTool } from "@/components/tools/hexfix-tool";

export const metadata: Metadata = { title: "Hex fix" };

export default function Page() {
  return <HexFixTool />;
}
