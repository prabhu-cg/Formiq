import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectPage } from "@/components/project/project-page";

export const metadata: Metadata = { title: "Project" };

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProjectPage id={id} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      <Content params={params} />
    </Suspense>
  );
}
