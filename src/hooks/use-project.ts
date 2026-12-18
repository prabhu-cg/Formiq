"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Project } from "@/schemas";
import { getProject, saveProject } from "@/storage/projects";

export type SaveState = "saved" | "saving" | "error";
type Load = { status: "loading" } | { status: "missing" } | { status: "error"; message: string } | { status: "ready"; project: Project };

/**
 * Loads one project and exposes `update(fn)`. Edits apply instantly in memory and are
 * written to IndexedDB after a short pause, on tab hide, and on unmount.
 */
export function useProject(id: string) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const ref = useRef<Project | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);
  const dead = useRef(false);

  const flush = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (dead.current || !dirty.current || !ref.current) return;
    dirty.current = false;
    setSaveState("saving");
    try {
      await saveProject(ref.current);
      setSaveState("saved");
    } catch {
      dirty.current = true;
      setSaveState("error");
    }
  }, []);

  useEffect(() => {
    dead.current = false;
    let alive = true;
    getProject(id)
      .then((p) => {
        if (!alive) return;
        ref.current = p;
        setLoad(p ? { status: "ready", project: p } : { status: "missing" });
      })
      .catch((e: Error) => alive && setLoad({ status: "error", message: e.message || "Couldn't open this project." }));
    const hide = () => document.visibilityState === "hidden" && void flush();
    const unload = () => void flush();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", unload);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", unload);
      void flush();
    };
  }, [id, flush]);

  const update = useCallback(
    (fn: (p: Project) => Project) => {
      if (!ref.current) return;
      const next = fn(ref.current);
      if (next === ref.current) return;
      ref.current = next;
      dirty.current = true;
      setLoad({ status: "ready", project: next });
      setSaveState("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 400);
    },
    [flush],
  );

  /** Stop any pending write (used before deleting the project so it cannot be re-created). */
  const discardPending = useCallback(() => {
    dead.current = true;
    dirty.current = false;
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const reload = useCallback(async () => {
    await flush();
    const p = await getProject(id);
    ref.current = p;
    setLoad(p ? { status: "ready", project: p } : { status: "missing" });
  }, [id, flush]);

  return { load, saveState, update, flush, discardPending, reload };
}
