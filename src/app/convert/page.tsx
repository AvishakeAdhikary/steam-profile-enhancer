import type { Metadata } from "next";
import { ConvertTool } from "@/components/tools/convert-tool";

export const metadata: Metadata = { title: "Converter" };

export default function Page() {
  return <ConvertTool />;
}
