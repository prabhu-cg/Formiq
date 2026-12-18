import type { Metadata } from "next";
import { SettingsView } from "@/components/workspace/settings-view";

export const metadata: Metadata = { title: "Settings" };
export default function Page() {
  return <SettingsView />;
}
