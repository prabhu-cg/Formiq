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
import { TARGET_LABELS, downloadFile } from "@/prompt-generator";
import { TARGET_FORMATS, type Settings, type TargetFormat } from "@/schemas";
import { createBackup, importBackup, parseBackup, serializeBackup, type ParsedBackup } from "@/storage/backup";
import { deleteAllData } from "@/storage/projects";
import { DepthSelect } from "./composer";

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
const TARGET_ITEMS = TARGET_FORMATS.map((t) => ({ value: t, label: TARGET_LABELS[t] }));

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
        <div className="rounded-lg border bg-panel p-4" role="region" aria-label="Restore options">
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

  const setThemePref = (t: Settings["theme"]) => {
    setTheme(t);
    void update({ theme: t });
  };

  return (
    <PageBody>
      <PageHeader title="Settings" description="Everything here is stored on this device." />

      <Section id="appearance" title="Appearance">
        <Row label="Theme" hint="System follows your device setting.">
          {mounted && <Segmented label="Theme" value={(theme as Settings["theme"]) ?? "system"} onChange={setThemePref} options={[{ value: "system", label: "System" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />}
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
              {TARGET_FORMATS.map((t) => <SelectItem key={t} value={t}>{TARGET_LABELS[t]}</SelectItem>)}
            </SelectContent>
          </Select>
        </Row>
        <Row label="Welcome guide" hint="The short “How Formiq works” panel on the Workspace.">
          <Button variant="outline" size="sm" disabled={!settings.onboardingDismissed} onClick={() => void update({ onboardingDismissed: false })}>
            <RotateCcw data-icon="inline-start" /> Show again
          </Button>
        </Row>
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
            setTheme("system");
            toast.success("All local data deleted");
          }}
        />
      </Section>
    </PageBody>
  );
}
