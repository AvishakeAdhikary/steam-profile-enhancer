import type { Metadata } from "next";
import { AvatarTool } from "@/components/tools/avatar-tool";

export const metadata: Metadata = { title: "Avatar studio" };

export default function Page() {
  return <AvatarTool />;
}
