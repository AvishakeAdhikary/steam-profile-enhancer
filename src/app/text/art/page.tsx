import type { Metadata } from "next";
import { ArtTool } from "@/components/tools/text-tools";

export const metadata: Metadata = { title: "Text art" };

export default function Page() {
  return <ArtTool />;
}
