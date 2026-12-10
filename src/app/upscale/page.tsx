import type { Metadata } from "next";
import { UpscaleTool } from "@/components/tools/upscale-tool";

export const metadata: Metadata = { title: "Upscale" };

export default function Page() {
  return <UpscaleTool />;
}
