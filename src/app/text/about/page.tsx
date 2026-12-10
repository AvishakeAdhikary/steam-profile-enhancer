import type { Metadata } from "next";
import { AboutTool } from "@/components/tools/text-tools";

export const metadata: Metadata = { title: "About me" };

export default function Page() {
  return <AboutTool />;
}
