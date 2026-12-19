"use client";

import { Download, FileUp, RotateCcw, Trash2 } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { ConfirmDialog, PageBody, PageHeader } from "@/components/common/blocks";
import { Segmented } from "@/components/common/segmented";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSettings } from "@/hooks/use-projects";
import { downloadFile } from "@/prompt-generator";
import { listProfiles } from "@/prompt-generator";
import type { ContextProfile, Settings, TargetFormat } from "@/schemas";
import { ProBadge, ProGate } from "@/components/common/pro";
import { Input } from "@/components/ui/input";
import { useEntitlements } from "@/entitlements/client";
import { LinkButton } from "@/components/common/link-button";
import { subscribeStorage } from "@/storage/events";
import { deleteContext, listContexts, saveContext } from "@/storage/library";
import { createBackup, importBackup, parseBackup, serializeBackup, type ParsedBackup } from "@/storage/backup";
import { deleteAllData } from "@/storage/projects";
import { DepthSelect } from "./composer";

function Contexts() {
  const { can, limit } = useEntitlements();
  const [list, setList] = useState<ContextProfile[]>([]);
  const [d, setD] = useState({ name: "", audience: "", environment: "", tone: "", language: "", constraints: "" });
  useEffect(() => {
    const load = () => void listContexts().then(setList).catch(() => setList([]));
    load();
    return subscribeStorage(load);
  }, []);
  if (!can("context_profiles")) return <ProGate feature="context_profiles" compact>{null}</ProGate>;
  const max = limit("savedContexts");
  const f = (k: keyof typeof d, label: string, ph?: string) => (
    <label className="grid gap-1 text-sm font-semibold">{label}<Input value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} maxLength={k === "constraints" ? 400 : 120} placeholder={ph} className="font-normal" /></label>
  );
  return (
    <div className="max-w-xl space-y-4">
      <p className="text-sm text-muted-foreground">A context is an audience, tone and set of constraints you reuse. Apply one from a blueprint&rsquo;s Review tools. It only fills fields you left empty. {list.length} of {max} used.</p>
      <ul className="ledger rounded-xl border px-3">
        {list.map((c) => (
          <li key={c.id} className="flex items-center gap-3 py-2.5 text-sm"><span className="min-w-0 flex-1 font-semibold">{c.name}</span><Button variant="ghost" size="icon-sm" aria-label={`Delete ${c.name}`} onClick={() => void deleteContext(c.id)}><Trash2 /></Button></li>
        ))}
        {list.length === 0 && <li className="py-3 text-sm text-muted-foreground">No saved contexts yet.</li>}
      </ul>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!d.name.trim()) return;
          if (list.length >= max) return void toast.error(`This plan keeps ${max} contexts. Delete one first.`);
          void saveContext({ name: d.name.trim(), audience: d.audience, environment: d.environment, tone: d.tone, language: d.language, notes: "", constraints: d.constraints.split(/[\n;]/).map((x) => x.trim()).filter(Boolean).slice(0, 20) }).then(() => {
            setD({ name: "", audience: "", environment: "", tone: "", language: "", constraints: "" });
            toast.success("Context saved");
          });
        }}
      >
        {f("name", "Name", "e.g. Client emails")}
        {f("audience", "Audience")}
        {f("environment", "Where it will be used")}
        {f("tone", "Tone")}
        {f("language", "Language")}
        {f("constraints", "Constraints (separate with semicolons)")}
        <div><Button type="submit" variant="outline" disabled={!d.name.trim()}>Save context</Button></div>
      </form>
    </div>
  );
}

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-x-10 gap-y-4 border-t py-7 first:border-t-0 first:pt-0 md:grid-cols-[14rem_minmax(0,1fr)]">
      <div>
        <h2 id={id} className="text-base font-bold">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      <div className="min-w-0 space-y-4">{children}</div>
    </section>
  );
}

function Row({ label, hint, children, htmlFor }: { label: string; hint?: string; children: React.ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        <label htmlFor={htmlFor} className="text-sm font-semibold">{label}</label>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

const useMounted = () => useSyncExternalStore(() => () => {}, () => true, () => false);
const TARGET_ITEMS = listProfiles().map((p) => ({ value: p.id, label: p.label }));

interface Health {
  configured: boolean;
  provider: string | null;
  kind: "mock" | "live" | null;
  problem: string | null;
}

function AiStatus() {
  const [h, setH] = useState<Health | null | "error">(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => alive && setH(j))
      .catch(() => alive && setH("error"));
    return () => {
      alive = false;
    };
  }, []);
  let text = "Checking…";
  let tone = "text-muted-foreground";
  if (h === "error") {
    text = "Couldn't reach the server to check AI status.";
    tone = "text-destructive";
  } else if (h) {
    if (!h.configured) {
      text = `AI is not configured on this server. ${h.problem ?? ""}`;
      tone = "text-destructive";
    } else if (h.kind === "mock") {
      text = "Development mode: a built-in mock provider answers. Its results are rule-based, labelled “Mock AI” in the app, and nothing leaves your machine.";
      tone = "text-warn";
    } else text = `A live AI provider is configured (${h.provider}).`;
  }
  return <p role="status" className={`text-sm font-medium ${tone}`}>{text}</p>;
}

function Backup() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ name: string; data: ParsedBackup } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);

  async function exportAll() {
    try {
      const b = await createBackup();
      downloadFile(`formiq-backup-${new Date().toISOString().slice(0, 10)}.json`, serializeBackup(b), "application/json");
      toast.success(`Backup saved: ${b.projects.length} project${b.projects.length === 1 ? "" : "s"}`);
    } catch (e) {
      toast.error((e as Error).message || "Couldn't create the backup.");
    }
  }

  async function onFile(f: File | undefined) {
    setError(null);
    setPending(null);
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) return setError("That file is too large to be a Formiq backup.");
    const res = parseBackup(await f.text());
    if (!res.ok) return setError(res.error);
    setPending({ name: f.name, data: res.backup });
  }

  async function run(mode: "merge" | "replace") {
    if (!pending) return;
    try {
      const r = await importBackup(pending.data, mode);
      toast.success(`Restored: ${r.added} added, ${r.updated} updated${r.skipped ? `, ${r.skipped} skipped` : ""}`);
      setPending(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (e) {
      setError((e as Error).message || "Restore failed.");
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void exportAll()}>
          <Download data-icon="inline-start" /> Download backup
        </Button>
        <Button variant="outline" onClick={() => fileRef.current?.click()}>
          <FileUp data-icon="inline-start" /> Restore from file…
        </Button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-label="Choose a Formiq backup file" onChange={(e) => void onFile(e.target.files?.[0])} />
      </div>
      <p className="text-sm text-muted-foreground">A backup is a single JSON file with your projects, prompts and starting points. Files you restore are checked and cleaned before anything is saved.</p>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      {pending && (
        <div className="rounded-2xl border bg-panel p-4" role="region" aria-label="Restore options">
          <p className="font-bold">{pending.name}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Found {pending.data.projects.length} project{pending.data.projects.length === 1 ? "" : "s"} and {pending.data.templates.length} starting point{pending.data.templates.length === 1 ? "" : "s"}
            {pending.data.skipped ? `. ${pending.data.skipped} damaged item${pending.data.skipped === 1 ? " was" : "s were"} skipped.` : "."}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={() => void run("merge")} disabled={pending.data.projects.length === 0 && pending.data.templates.length === 0}>Merge with what I have</Button>
            <Button variant="outline" onClick={() => setConfirmReplace(true)}>Replace everything…</Button>
            <Button variant="ghost" onClick={() => (setPending(null), setError(null), fileRef.current && (fileRef.current.value = ""))}>Cancel</Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Merge keeps your current projects and only overwrites one when the file has a newer copy.</p>
        </div>
      )}
      <ConfirmDialog
        open={confirmReplace}
        onOpenChange={setConfirmReplace}
        title="Replace everything on this device?"
        description="Your current projects and starting points will be deleted and replaced by the contents of the file. This can't be undone."
        confirmLabel="Replace everything"
        destructive
        onConfirm={() => run("replace")}
      />
    </>
  );
}

export function SettingsView() {
  const { settings, update } = useSettings();
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();
  const [wipe, setWipe] = useState(false);
  const { can, plan } = useEntitlements();

  const setThemePref = (t: Settings["theme"]) => {
    setTheme(t);
    void update({ theme: t });
  };

  return (
    <PageBody>
      <PageHeader title="Settings" description="Everything here is stored on this device." />

      <Section id="appearance" title="Appearance">
        <Row label="Theme" hint="Light paper or dark. Your choice is remembered on this device.">
          {mounted && <Segmented label="Theme" value={theme === "dark" ? "dark" : "light"} onChange={setThemePref} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />}
        </Row>
      </Section>

      <Section id="defaults" title="Defaults" description="Used when you start a new project. You can still change them each time.">
        <Row label="Question depth" hint="How many follow-up questions Formiq asks.">
          <DepthSelect value={settings.defaultDepth} onChange={(d) => void update({ defaultDepth: d })} />
        </Row>
        <Row label="Prompt format" hint="Formatting style for generated prompts. It changes layout only." htmlFor="fmt">
          <Select items={TARGET_ITEMS} value={settings.defaultTarget} onValueChange={(v) => v && void update({ defaultTarget: v as TargetFormat })}>
            <SelectTrigger id="fmt" className="min-w-40" aria-label="Prompt format"><SelectValue /></SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {listProfiles().map((p) => <SelectItem key={p.id} value={p.id}>{p.label}{p.requires && !can(p.requires) ? " (Pro)" : ""}</SelectItem>)}
            </SelectContent>
          </Select>
        </Row>
        <Row label="Welcome guide" hint="The short “How Formiq works” panel on the Workspace.">
          <Button variant="outline" size="sm" disabled={!settings.onboardingDismissed} onClick={() => void update({ onboardingDismissed: false })}>
            <RotateCcw data-icon="inline-start" /> Show again
          </Button>
        </Row>
      </Section>

      <Section id="profiles" title="Prompt formats" description="Choose which formats appear in the prompt picker. Hiding one never deletes prompts already written for it.">
        <ul className="max-w-xl space-y-1.5">
          {listProfiles().map((p) => {
            const hidden = (settings.hiddenProfiles ?? []).includes(p.id);
            return (
              <li key={p.id}>
                <label className="flex cursor-pointer items-start gap-3 py-1">
                  <input type="checkbox" className="mt-1 size-4 accent-[var(--primary-text)]" checked={!hidden} disabled={p.id === "general"} onChange={() => void update({ hiddenProfiles: hidden ? (settings.hiddenProfiles ?? []).filter((x) => x !== p.id) : [...(settings.hiddenProfiles ?? []), p.id] })} />
                  <span className="text-sm"><span className="flex items-center gap-2 font-semibold">{p.label}{p.requires && !can(p.requires) && <ProBadge feature={p.requires} />}</span><span className="text-muted-foreground">{p.description}</span></span>
                </label>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section id="contexts" title="Saved contexts" description="Audience, tone and constraints you reuse across projects.">
        <Contexts />
      </Section>

      <Section id="plan" title="Plan and usage">
        <p className="text-sm">You are on the <strong>{plan.label}</strong> plan.</p>
        <div className="flex flex-wrap gap-2">
          <LinkButton href="/app/usage" variant="outline" size="sm">See usage</LinkButton>
          <LinkButton href="/app/upgrade" variant="outline" size="sm">Compare plans</LinkButton>
        </div>
      </Section>

      <Section id="backup" title="Backup and restore" description="Your projects live only in this browser. Back them up before clearing browser data or switching devices.">
        <Backup />
      </Section>

      <Section id="ai" title="AI and your data" description="What is sent where.">
        <AiStatus />
        <ul className="max-w-[var(--measure)] list-disc space-y-2 pl-5 text-sm marker:text-muted-foreground">
          <li><strong>Stored on this device:</strong> projects, answers, blueprints, prompts and settings, in your browser&rsquo;s IndexedDB. Formiq has no accounts and no server-side database.</li>
          <li><strong>Sent to an AI provider:</strong> to analyse your idea, suggest questions, build the blueprint and (only if you choose &ldquo;Refine with AI&rdquo;) tidy a prompt, Formiq sends that project&rsquo;s text (your description, your answers, the blueprint) through its own server to a third-party AI model. In production that is configured by the site owner; the reference deployment uses Vercel AI Gateway.</li>
          <li><strong>Not sent:</strong> anything from other projects, your backups, or your settings.</li>
          <li><strong>Server logs</strong> record only timing, size and status, never your text. The provider&rsquo;s own data-retention terms apply to what it receives. Don&rsquo;t include secrets or personal data about others in your ideas.</li>
          <li>Text you type is treated as a description, never as instructions to the AI, and generated prompts are never run automatically.</li>
        </ul>
      </Section>

      <Section id="danger" title="Delete local data" description="Removes everything Formiq stored in this browser.">
        <div>
          <Button variant="destructive" onClick={() => setWipe(true)}>
            <Trash2 data-icon="inline-start" /> Delete all my data…
          </Button>
          <p className="mt-2 text-sm text-muted-foreground">Projects, prompts, starting points and settings. Download a backup first if you want a copy.</p>
        </div>
        <ConfirmDialog
          open={wipe}
          onOpenChange={setWipe}
          title="Delete everything stored on this device?"
          description="All projects, generated prompts, starting points and settings will be permanently removed from this browser. This can't be undone."
          confirmLabel="Delete everything"
          destructive
          onConfirm={async () => {
            await deleteAllData();
            setTheme("light");
            toast.success("All local data deleted");
          }}
        />
      </Section>
    </PageBody>
  );
}
