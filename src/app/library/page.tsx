import type { Metadata } from "next";
import { LibraryView } from "@/components/workspace/library-view";

export const metadata: Metadata = { title: "Prompt Library" };
export default function Page() {
  return <LibraryView />;
}
