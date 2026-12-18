"use client";

import { useCallback, useEffect, useState } from "react";
import type { Project, Settings } from "@/schemas";
import { SettingsSchema } from "@/schemas";
import { isStorageAvailable } from "@/storage/db";
import { subscribeStorage } from "@/storage/events";
import { listProjects } from "@/storage/projects";
import { getSettings, saveSettings } from "@/storage/settings";

export function useProjects() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isStorageAvailable()) {
      setError("This browser can't store projects locally (IndexedDB is unavailable).");
      setProjects([]);
      return;
    }
    try {
      setProjects(await listProjects());
      setError(null);
    } catch (e) {
      setError((e as Error).message || "Couldn't read your saved projects.");
      setProjects([]);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
    return subscribeStorage(() => void load());
  }, [load]);

  return { projects, loading: projects === null, error, reload: load };
}

const DEFAULTS: Settings = SettingsSchema.parse({});

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      getSettings()
        .then((s) => alive && (setSettings(s), setReady(true)))
        .catch(() => alive && setReady(true));
    void load();
    const off = subscribeStorage(() => void load());
    return () => {
      alive = false;
      off();
    };
  }, []);

  const update = useCallback(async (patch: Partial<Settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    try {
      setSettings(await saveSettings(patch));
    } catch {
      /* keep optimistic value for this session */
    }
  }, []);

  return { settings, ready, update };
}
