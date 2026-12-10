import type { Metadata } from "next";
import { LibraryTool } from "@/components/tools/library-tool";

export const metadata: Metadata = { title: "Library" };

export default function Page() {
  return <LibraryTool />;
}
