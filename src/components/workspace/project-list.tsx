"use client";

import { Copy, FolderOpen, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { CATEGORY_LABEL, ConfirmDialog, STAGE_LABEL, formatDate } from "@/components/common/blocks";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LIMITS, type Project } from "@/schemas";
import { deleteProject, duplicateProject, renameProject } from "@/storage/projects";
import { truncate } from "@/utils/text";

export function projectCategory(p: Project): string {
  return CATEGORY_LABEL[p.blueprint?.overview.category ?? p.intent?.primaryCategory ?? "general"];
}

export function projectStatus(p: Project): string {
  if (p.stage === "prompt" && p.prompts.length) return "Prompt ready";
  if (p.stage === "blueprint") return "Blueprint in progress";
  if (p.stage === "discovery") return "Questions in progress";
  return STAGE_LABEL[p.stage] ?? "In progress";
}

function RenameDialog({ project, open, onOpenChange }: { project: Project; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [name, setName] = useState(project.name);
  const [err, setErr] = useState<string | null>(null);
  async function save() {
    try {
      await renameProject(project.id, name);
      toast.success("Renamed");
      onOpenChange(false);
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className="grid gap-4"
        >
          <DialogHeader>
            <DialogTitle>Rename project</DialogTitle>
            <DialogDescription>Only the name changes. Your description and answers stay as they are.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor={`rn-${project.id}`}>Project name</Label>
            <Input id={`rn-${project.id}`} value={name} maxLength={LIMITS.projectNameMax} onChange={(e) => (setName(e.target.value), setErr(null))} autoFocus aria-invalid={Boolean(err)} />
            {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!name.trim()}>Save name</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ProjectMenu({ project, onDeleted }: { project: Project; onDeleted?: () => void }) {
  const router = useRouter();
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${project.name}`} />}>
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={() => router.push(`/app/project/${project.id}`)}>
            <FolderOpen /> Open
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setRenaming(true)}>
            <Pencil /> Rename
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={async () => {
              try {
                await duplicateProject(project.id);
                toast.success("Project duplicated");
              } catch (e) {
                toast.error((e as Error).message);
              }
            }}
          >
            <Copy /> Duplicate
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}>
            <Trash2 /> Delete…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {renaming && <RenameDialog project={project} open={renaming} onOpenChange={setRenaming} />}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete “${truncate(project.name, 40)}”?`}
        description="This removes the project, its answers, blueprint and generated prompts from this device. It can't be undone. Export a backup from Settings first if you might want it back."
        confirmLabel="Delete project"
        destructive
        onConfirm={async () => {
          await deleteProject(project.id);
          toast.success("Project deleted");
          onDeleted?.();
        }}
      />
    </>
  );
}

export function ProjectRow({ project, compact }: { project: Project; compact?: boolean }) {
  return (
    <li className="flex items-start gap-3 py-3.5">
      <div className="min-w-0 flex-1">
        <Link href={`/app/project/${project.id}`} className="block truncate font-bold hover:underline">
          {project.name}
        </Link>
        {!compact && <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">{truncate(project.originalDescription.replace(/\s+/g, " "), 140)}</p>}
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span>{projectCategory(project)}</span>
          <span aria-hidden>·</span>
          <span>{projectStatus(project)}</span>
          <span aria-hidden>·</span>
          <time dateTime={project.updatedAt}>{formatDate(project.updatedAt)}</time>
        </p>
      </div>
      <ProjectMenu project={project} />
    </li>
  );
}
