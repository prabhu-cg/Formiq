import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/common/blocks";
import { LinkButton } from "@/components/common/link-button";

export const metadata: Metadata = { title: "Upgrade to Pro" };

export default function UpgradePage() {
  return (
    <PageBody>
      <PageHeader title="Upgrade to Pro" description="Pro isn't available in this version." />
      <div className="max-w-[var(--measure)] space-y-5">
        <p>
          Formiq V1.0 has no paid plan, no checkout and no account. Everything you see, including unlimited projects, all four prompt formats and every export, works today and is
          not locked behind anything.
        </p>
        <p className="text-muted-foreground">
          No Pro features or prices have been announced, so there&rsquo;s nothing to buy and nothing here asks for payment details.
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <LinkButton href="/" size="lg" className="h-9 px-4 font-bold">
            Back to the workspace <ArrowRight data-icon="inline-end" />
          </LinkButton>
          <LinkButton href="/settings#backup" variant="outline" size="lg" className="h-9 px-4">
            Back up your projects
          </LinkButton>
        </div>
      </div>
    </PageBody>
  );
}
