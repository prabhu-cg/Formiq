import type { Metadata } from "next";
import { TemplatesView } from "@/components/workspace/templates-view";

export const metadata: Metadata = { title: "Templates" };
export default function Page() {
  return <TemplatesView />;
}
