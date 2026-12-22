import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { ProvenanceBadge } from "@/components/common/provenance";
import { LinkButton } from "@/components/common/link-button";
import { WRAP } from "@/components/marketing/chrome";
import { BlueprintExample, ComposerExample, HeroSheet, PromptExample, QuestionExample } from "@/components/marketing/sheets";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/marketing/motion";
import { buildBlueprint } from "@/blueprint/build";
import { analyzeIntent } from "@/intent/heuristics";
import { composePrompt, TARGET_LABELS } from "@/prompt-generator/compose";
import type { TargetFormat } from "@/schemas";

const SAMPLE_IDEA = "Write a blog post about adopting a rescue dog, for first-time owners. Under 600 words, warm and practical.";
const SAMPLE_LAYOUTS: { target: TargetFormat; text: string }[] = (() => {
  const intent = analyzeIntent(SAMPLE_IDEA);
  const bp = buildBlueprint({ description: SAMPLE_IDEA, intent, qa: [] });
  return (["general", "chatgpt", "claude", "gemini"] as const).map((target) => ({ target, text: composePrompt(bp, target, "standard").split("\n").slice(0, 16).join("\n") }));
})();

const STATIONS = [
  { n: "1", title: "Say it loosely", body: "Write what you want the way you would tell a colleague. A sentence is enough. You don't need to know anything about prompts.", node: <ComposerExample />, side: "left" },
  { n: "2", title: "Answer only what matters", body: "Formiq works out what is missing and asks about it, one question at a time, most important first. It never asks what you already told it, and you can skip, say “I don’t know”, go back or change an answer.", node: <QuestionExample />, side: "right" },
  { n: "3", title: "Check the blueprint behind it", body: "Your answers become a plan the prompt is written from. Open it any time: every line is editable, and every line shows whether you said it, Formiq inferred it, or it is an assumption.", node: <BlueprintExample />, side: "left" },
  { n: "4", title: "Copy a complete prompt", body: "Answer the last question and the prompt is written straight away: one self-contained prompt, laid out for General use, ChatGPT, Claude or Gemini. Edit it, export it, and see a plain check of how complete your instructions are. In a hurry? “Just give me the prompt” skips the questions and labels every guess as an assumption.", node: <PromptExample />, side: "right" },
] as const;

const FEATURES = [
  ["Questions you can skip", "One at a time. Skip, say “I don’t know”, go back, or change any earlier answer. Choose Quick, Balanced or Thorough."],
  ["A blueprint you can edit", "Six sections. Add, remove or reorder lines, mark one as an assumption, or regenerate a single section without losing what you wrote."],
  ["Four prompt layouts", "General, ChatGPT, Claude and Gemini. They change the layout only. Formiq has not tested how any model performs with them, and doesn’t claim to."],
  ["An honest quality check", "A fixed set of rules that scores how complete and consistent your instructions are, with the reason for every warning. It is not a prediction of the AI’s answer."],
  ["Saved on your device", "Reopen any project later, back everything up as one file, or delete it all in one click. No account."],
  ["Copy or export", "Copy the prompt, or download it as Markdown or plain text."],
] as const;

const FAQ = [
  ["Is Formiq free? Do I need an account?", "There is no account and no paid plan in this version. Open the app and start."],
  ["Which AI does it use?", "This public demo runs a built-in, rule-based assistant. It is labelled “Mock AI” wherever its results appear, and it is a keyword-based stand-in rather than a live model. Whoever runs a Formiq deployment can connect a live AI provider instead."],
  ["Will the prompt work in ChatGPT, Claude and Gemini?", "The prompt is plain text you can paste anywhere. The four layouts follow each vendor’s published prompting style, but Formiq has not tested model-specific performance and makes no promise about results."],
  ["What does the quality score mean?", "It is an instruction quality assessment: fixed rules checking whether your instructions are clear, specific, complete and consistent. It cannot tell you how an AI will respond."],
  ["Where are my projects stored?", "In your browser, on this device. Clearing your browser data deletes them, so use the backup button in Settings if they matter to you."],
  ["Does Formiq make things up?", "It is built to show its guesses instead of hiding them. Anything it can't know becomes an open question, and anything it guesses is marked Inferred or Assumed so you can change it. Check the marked lines before you rely on them."],
] as const;

export default function LandingPage() {
  return (
    <>
      {/* Hero: the working action and the sheet it fills in */}
      <section aria-labelledby="hero-h" className="bg-surface">
        <div className={`${WRAP} grid grid-cols-1 items-start gap-x-12 gap-y-12 py-12 sm:py-16 lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)] lg:py-20`}>
        <div className="min-w-0">
          <h1 id="hero-h" className="hero-in text-4xl sm:text-5xl lg:text-6xl" style={{ ["--i" as string]: 0 }}>
            Say it loosely.
            <br />
            Get it exactly.
          </h1>
          <p className="hero-in mt-6 max-w-[34rem] text-lg leading-relaxed text-ink" style={{ ["--i" as string]: 1 }}>
            Formiq asks only the questions that would change the result, then writes your AI prompt from a blueprint you can read and edit.
          </p>
          <form action="/app" method="get" className="hero-in mt-8" style={{ ["--i" as string]: 2 }}>
            <input type="hidden" name="go" value="1" />
            <label htmlFor="hero-idea" className="sr-only">Describe what you want to achieve</label>
            <textarea
              id="hero-idea"
              name="idea"
              rows={4}
              maxLength={4000}
              placeholder={"Describe what you want to achieve.\nIt doesn't have to be perfect."}
              className="block min-h-32 w-full resize-y rounded-lg border border-input bg-card px-4 py-3.5 text-md leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-2"
            />
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Button type="submit" size="lg">
                Understand my idea <ArrowRight data-icon="inline-end" />
              </Button>
              <p className="text-sm text-muted-foreground">No account. Nothing is sent until you press the button.</p>
            </div>
            <p className="mt-3 max-w-[34rem] text-sm text-muted-foreground">
              This public demo runs a built-in <span className="font-semibold text-foreground">Mock AI</span>: rule-based and labelled wherever it appears, not a live model.
            </p>
          </form>
        </div>
        <HeroSheet />
        </div>
      </section>

      {/* How it works: four stations, each a real screen */}
      <section id="how" aria-labelledby="how-h" className="scroll-mt-20 border-t bg-background py-16 sm:py-24">
        <div className={WRAP}>
          <Reveal>
            <h2 id="how-h" className="max-w-[20ch] text-3xl sm:text-4xl lg:text-5xl">From a half-formed thought to a prompt, one sheet at a time.</h2>
          </Reveal>
          <ol className="mt-12 space-y-16 sm:space-y-24">
            {STATIONS.map((s) => (
              <li key={s.n}>
                <Reveal className={`grid grid-cols-1 items-center gap-x-14 gap-y-6 lg:grid-cols-2 ${s.side === "right" ? "lg:[&>div:first-child]:order-2" : ""}`}>
                <div className="min-w-0 max-w-[30rem]">
                  <p className="font-display text-4xl leading-none text-primary-text" aria-hidden>{s.n}</p>
                  <h3 className="mt-3 font-display text-3xl leading-tight font-medium text-foreground">{s.title}</h3>
                  <p className="mt-3 text-md leading-relaxed text-ink">{s.body}</p>
                </div>
                <div className={`min-w-0 ${s.side === "right" ? "lg:justify-self-start" : "lg:justify-self-end"}`}>{s.node}</div>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Provenance: the idea only Formiq proves */}
      <section id="honest" aria-labelledby="honest-h" className="scroll-mt-20 border-t bg-surface py-16 sm:py-24">
        <div className={`${WRAP} grid grid-cols-1 gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]`}>
          <Reveal>
            <h2 id="honest-h" className="max-w-[16ch] text-3xl sm:text-4xl lg:text-5xl">Every line says where it came from.</h2>
            <p className="mt-5 max-w-[36rem] text-lg leading-relaxed text-ink">
              The gaps in a vague idea tend to get filled with guesses nobody sees. Formiq marks them. What you said stays yours, what it read between the lines is flagged, and what it had to assume is labelled so you can change it.
            </p>
            <p className="font-display mt-8 max-w-[24ch] text-2xl leading-snug text-foreground">What it can&rsquo;t know, it asks. What you didn&rsquo;t say is marked, never silently added.</p>
          </Reveal>
          <Reveal delay={140} className="self-start">
          <ul className="ledger rounded-2xl border bg-card px-5 sm:px-6">
            {[
              ["confirmed", "You said it", "You typed it, or you answered a question. This part is yours."],
              ["inferred", "Formiq inferred it", "Read between the lines of what you wrote. Worth a quick check."],
              ["assumption", "Formiq assumed it", "You said “I don’t know”, so a sensible default was used and labelled. Change it any time."],
            ].map(([mark, title, body]) => (
              <li key={mark} className="flex items-start gap-4 py-5">
                <ProvenanceBadge value={mark as "confirmed"} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-foreground">{title}</p>
                  <p className="mt-0.5 text-md text-ink">{body}</p>
                </div>
              </li>
            ))}
          </ul>
          </Reveal>
        </div>
      </section>

      {/* Capabilities as a ledger, not a card grid */}
      <section id="features" aria-labelledby="features-h" className="scroll-mt-20 border-t bg-background py-16 sm:py-24">
        <div className={`${WRAP} grid grid-cols-1 gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]`}>
          <Reveal className="lg:sticky lg:top-24 lg:self-start">
            <h2 id="features-h" className="text-2xl sm:text-3xl lg:text-4xl">Everything stays in your hands.</h2>
          </Reveal>
          <Reveal delay={120}>
          <dl className="ledger">
            {FEATURES.map(([t, b]) => (
              <div key={t} className="grid grid-cols-1 gap-x-8 gap-y-1 py-5 sm:grid-cols-[13rem_minmax(0,1fr)]">
                <dt className="font-semibold text-foreground">{t}</dt>
                <dd className="text-md text-ink">{b}</dd>
              </div>
            ))}
          </dl>
          </Reveal>
        </div>
      </section>

      {/* Same blueprint, four layouts (generated by the real composer) */}
      <section id="layouts" aria-labelledby="layouts-h" className="scroll-mt-20 border-t bg-surface py-16 sm:py-24">
        <div className={WRAP}>
          <Reveal className="grid grid-cols-1 gap-x-16 gap-y-4 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
            <h2 id="layouts-h" className="max-w-[16ch] text-3xl sm:text-4xl lg:text-5xl">One blueprint, four layouts.</h2>
            <p className="max-w-[40rem] self-end text-lg leading-relaxed text-ink">
              The content is identical. Only the layout changes: plain headings, Markdown, XML-style tags, or persona and task labels. Formiq hasn&rsquo;t tested how any model performs with each, so choose whichever your tool handles best.
            </p>
          </Reveal>
          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
            {SAMPLE_LAYOUTS.map(({ target, text }, i) => (
              <Reveal key={target} delay={i * 90} className="min-w-0">
              <figure>
                <figcaption className="mb-2 text-sm font-semibold text-foreground">{TARGET_LABELS[target]}</figcaption>
                <pre tabIndex={0} aria-label={`${TARGET_LABELS[target]} layout, excerpt`} className="prompt-text h-64 overflow-auto rounded-2xl border bg-card p-4 whitespace-pre-wrap text-ink">{text}</pre>
              </figure>
              </Reveal>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted-foreground">Excerpts of the same example prompt, produced by Formiq&rsquo;s own composer.</p>
        </div>
      </section>

      {/* Privacy summary */}
      <section id="privacy" aria-labelledby="privacy-h" className="scroll-mt-20 border-t bg-background py-16 sm:py-24">
        <div className={`${WRAP} grid grid-cols-1 gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]`}>
          <Reveal>
            <h2 id="privacy-h" className="max-w-[14ch] text-3xl sm:text-4xl lg:text-5xl">Private by default.</h2>
            <p className="mt-5 max-w-[30rem] text-lg leading-relaxed text-ink">No account, no analytics, no ads. Here is exactly what happens to your text.</p>
            <p className="mt-6">
              <Link href="/privacy" className="font-semibold text-primary-text underline underline-offset-4">Read the full privacy details</Link>
            </p>
          </Reveal>
          <Reveal delay={140}>
          <dl className="ledger rounded-2xl border bg-surface px-5 sm:px-6">
            {[
              ["It lives on your device", "Projects, answers, blueprints and prompts are saved in your browser. There are no accounts and no server database."],
              ["You see what is sent", "Text goes to the AI only when you press a button that needs it: analyse, build the blueprint, or refine. Nothing from your other projects goes with it."],
              ["You can leave with it", "Download everything as one file, or delete it all in one click. Formiq sets no tracking cookies."],
            ].map(([t, b]) => (
              <div key={t} className="grid grid-cols-1 gap-x-8 gap-y-1 py-5 sm:grid-cols-[13rem_minmax(0,1fr)]">
                <dt className="font-semibold text-foreground">{t}</dt>
                <dd className="text-md text-ink">{b}</dd>
              </div>
            ))}
          </dl>
          </Reveal>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" aria-labelledby="faq-h" className="scroll-mt-20 border-t bg-surface py-16 sm:py-24">
        <div className={`${WRAP} grid grid-cols-1 gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]`}>
          <Reveal>
            <h2 id="faq-h" className="text-2xl sm:text-3xl lg:text-4xl">Questions, answered plainly.</h2>
          </Reveal>
          <Reveal delay={120}>
          <div className="ledger max-w-[46rem]">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-4 font-semibold text-foreground [&::-webkit-details-marker]:hidden">
                  {q}
                  <span aria-hidden className="mt-0.5 text-xl leading-none text-primary-text transition-transform duration-[140ms] group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 max-w-[62ch] text-md text-ink">{a}</p>
              </details>
            ))}
          </div>
          </Reveal>
        </div>
      </section>

      {/* Close */}
      <section aria-labelledby="close-h" className="border-t bg-background py-20 sm:py-28">
        <Reveal className={`${WRAP} text-center`}>
          <h2 id="close-h" className="mx-auto max-w-[18ch] text-3xl sm:text-4xl lg:text-5xl">Start with the idea you have.</h2>
          <p className="mx-auto mt-4 max-w-[34rem] text-lg text-ink">It doesn&rsquo;t have to be perfect. That&rsquo;s what the questions are for.</p>
          <div className="mt-8">
            <LinkButton href="/app" size="lg">
              Try Formiq <ArrowRight data-icon="inline-end" />
            </LinkButton>
          </div>
        </Reveal>
      </section>
    </>
  );
}
