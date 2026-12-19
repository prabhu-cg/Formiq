import { AppShell } from "@/components/shell/app-shell";
import { EntitlementsProvider } from "@/entitlements/client";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <EntitlementsProvider>
      <AppShell>{children}</AppShell>
    </EntitlementsProvider>
  );
}
