import type { Metadata } from "next";
import { UsageView } from "@/components/workspace/usage-view";

export const metadata: Metadata = { title: "Usage" };
export default function Page() {
  return <UsageView />;
}
