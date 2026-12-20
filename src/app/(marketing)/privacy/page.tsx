import type { Metadata } from "next";
import Link from "next/link";
import { WRAP } from "@/components/marketing/chrome";

export const metadata: Metadata = { title: "Privacy", description: "What Formiq stores, what it sends to an AI provider, and how you can export or delete your data." };

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="border-t py-8 first:border-t-0 first:pt-0">
      <h2 id={id} className="scroll-mt-24 text-2xl leading-tight">{title}</h2>
      <div className="mt-3 space-y-3 text-md text-ink [&_li]:mt-1.5 [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:marker:text-muted-foreground">{children}</div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className={`${WRAP} grid grid-cols-1 items-start justify-center gap-x-12 gap-y-8 py-12 sm:py-16 lg:grid-cols-[minmax(0,44rem)_15rem]`}>
      <div className="rounded-2xl border bg-card px-6 py-8 sm:px-10 sm:py-10">
        <h1 className="text-4xl sm:text-5xl">Privacy</h1>
        <p className="mt-3 text-lg text-ink">Formiq has no accounts. Your projects stay in your browser. Your text goes to an AI provider only when you press a button that needs it.</p>
        <p className="mt-2 text-sm text-muted-foreground">Last updated 18 December 2026.</p>
        <div className="mt-8">
          <Section id="device" title="What stays on your device">
            <ul>
              <li>Projects, your answers, blueprints, generated prompts, saved starting points and settings, in your browser&rsquo;s IndexedDB.</li>
              <li>Your light or dark choice, in your browser&rsquo;s local storage.</li>
              <li>Backups are files you download yourself. Formiq keeps no copy.</li>
            </ul>
            <p>Because this data lives only in your browser, clearing your browser data deletes it. Use <strong>Download backup</strong> in Settings if it matters to you.</p>
          </Section>
          <Section id="sent" title="What is sent for AI processing">
            <p>Formiq has four steps that use an AI provider: reading your idea, suggesting questions, building the blueprint, and (only if you choose it) refining a prompt. For those, the text of <strong>that one project</strong> is sent to Formiq&rsquo;s server, which passes it to the AI provider:</p>
            <ul>
              <li>your description, your answers and the blueprint, for the first three steps;</li>
              <li>the prompt and the blueprint, for refining.</li>
            </ul>
            <p><strong>Never sent:</strong> your other projects, your settings, your backups. Text you write is treated as a description of your idea, never as instructions to the AI, and generated prompts are never run for you.</p>
          </Section>
          <Section id="provider" title="Which provider, and what that means">
            <p>The public demo currently runs a built-in, rule-based assistant labelled <strong>Mock AI</strong>. It runs on Formiq&rsquo;s own server and does not pass your text to any third-party AI company.</p>
            <p>If whoever runs a Formiq deployment connects a live provider (for example through Vercel AI Gateway), your text is processed by that provider under its own terms and retention rules. Settings in the app always shows which kind is active. Please don&rsquo;t put secrets, or personal details about other people, in your ideas.</p>
          </Section>
          <Section id="logs" title="What the server records">
            <ul>
              <li>Formiq&rsquo;s own logs hold only metadata about each AI call: which step, which provider, success or failure, how long it took and how many tokens were used. <strong>They never contain your text.</strong></li>
              <li>Hosting (Vercel) keeps standard request logs, such as IP address and page path, under its own privacy policy.</li>
              <li>Requests are rate limited per IP address to prevent abuse.</li>
            </ul>
          </Section>
          <Section id="tracking" title="Cookies and tracking">
            <p>Formiq sets no cookies, runs no analytics and shows no ads.</p>
          </Section>
          <Section id="control" title="Your controls">
            <ul>
              <li><strong>Export:</strong> <Link href="/app/settings#backup" className="text-primary-text underline underline-offset-4">Download backup</Link> saves everything as one JSON file.</li>
              <li><strong>Delete:</strong> <Link href="/app/settings#danger" className="text-primary-text underline underline-offset-4">Delete all my data</Link> removes every project, prompt, starting point and setting from this browser.</li>
              <li><strong>Restore:</strong> backups you restore are checked and cleaned before anything is saved.</li>
            </ul>
          </Section>
        </div>
      </div>
      <nav aria-label="On this page" className="lg:sticky lg:top-24">
        <p className="text-sm font-semibold text-foreground">On this page</p>
        <ul className="ledger mt-2 text-base">
          {[["device", "What stays on your device"], ["sent", "What is sent for AI processing"], ["provider", "Which provider"], ["logs", "What the server records"], ["tracking", "Cookies and tracking"], ["control", "Your controls"]].map(([id, label]) => (
            <li key={id}><a href={`#${id}`} className="block py-2 text-ink hover:text-foreground hover:underline">{label}</a></li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
