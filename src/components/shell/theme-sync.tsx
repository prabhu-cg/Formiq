"use client";

import { useTheme } from "next-themes";
import { useEffect } from "react";
import { getSettings } from "@/storage/settings";
import { isStorageAvailable } from "@/storage/db";

/** On first load, adopt the theme saved in IndexedDB if localStorage has none (e.g. after a restore). */
export function ThemeSync() {
  const { setTheme } = useTheme();
  useEffect(() => {
    if (!isStorageAvailable()) return;
    try {
      const stored = localStorage.getItem("formiq-theme");
      if (stored === "system") setTheme("light"); // the system option no longer exists
      if (stored) return;
    } catch {
      return;
    }
    getSettings()
      .then((s) => {
        if (s.theme === "dark") setTheme("dark");
      })
      .catch(() => {});
  }, [setTheme]);
  return null;
}
