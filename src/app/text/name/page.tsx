import type { Metadata } from "next";
import { NameTool } from "@/components/tools/text-tools";

export const metadata: Metadata = { title: "Nickname fonts" };

export default function Page() {
  return <NameTool />;
}
