import type { Metadata } from "next";
import { BackgroundsTool } from "@/components/tools/backgrounds-tool";

export const metadata: Metadata = { title: "Backgrounds" };

export default function Page() {
  return <BackgroundsTool />;
}
