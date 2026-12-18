"use client";

import { FolderOpen, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyState, ErrorNotice, PageBody, PageHeader } from "@/components/common/blocks";
import { LinkButton } from "@/components/common/link-button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useProjects } from "@/hooks/use-projects";
import { ProjectRow, projectCategory, projectStatus } from "./project-list";

export function ProjectsView() {
  const { projects, loading, error, reload } = useProjects();
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    if (!projects) return [];
    const n = q.trim().toLowerCase();
    return n ? projects.filter((p) => [p.name, p.originalDescription, projectCategory(p), projectStatus(p)].join(" ").toLowerCase().includes(n)) : projects;
  }, [projects, q]);

  return (
    <PageBody>
      <PageHeader
        title="My Projects"
        description="Everything you've started, saved on this device. Pick one up where you left off."
        actions={
          <LinkButton href="/app">New project</LinkButton>
        }
      />
      {error ? (
        <ErrorNotice title="Couldn't load your projects" onRetry={() => void reload()}>{error}</ErrorNotice>
      ) : loading ? (
        <div className="space-y-3" aria-hidden>
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
        </div>
      ) : projects && projects.length === 0 ? (
        <EmptyState icon={FolderOpen} title="No projects yet" action={<LinkButton href="/app">Describe an idea</LinkButton>}>
          Start with a rough idea. Formiq saves your progress automatically, so you can close the tab and come back.
        </EmptyState>
      ) : (
        <>
          <div className="relative mb-2 max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects" aria-label="Search projects" className="pl-8" />
          </div>
          {shown.length === 0 ? (
            <p className="py-8 text-sm text-muted-foreground" role="status">No projects match &ldquo;{q}&rdquo;.</p>
          ) : (
            <ul className="ledger" aria-label={`${shown.length} projects`}>
              {shown.map((p) => <ProjectRow key={p.id} project={p} />)}
            </ul>
          )}
        </>
      )}
    </PageBody>
  );
}
