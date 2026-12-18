"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

/** The app's name and logo, as set in Settings → Branding. */
export type Brand = { name: string; logoUrl: string };

const DEFAULT: Brand = { name: "Pro Helper", logoUrl: "" };
const KEY = "prohelper.brand";
let cached: Brand | null = null;
let loading: Promise<Brand> | null = null;

function load(): Promise<Brand> {
  if (!loading) {
    loading = api<{ appName?: string; appLogoUrl?: string }>("/api/app-config")
      .then((c) => {
        cached = { name: (c.appName || "").trim() || DEFAULT.name, logoUrl: c.appLogoUrl || "" };
        try {
          localStorage.setItem(KEY, JSON.stringify(cached));
        } catch {}
        return cached;
      })
      .catch(() => cached || DEFAULT);
  }
  return loading;
}

/** Last saved brand at once (no flash of the old name), then the live one. */
export function useBrand(): Brand {
  const [brand, setBrand] = useState<Brand>(() => {
    if (cached) return cached;
    if (typeof window === "undefined") return DEFAULT;
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || "null");
      if (saved?.name) return saved as Brand;
    } catch {}
    return DEFAULT;
  });
  useEffect(() => {
    let live = true;
    void load().then((b) => live && setBrand(b));
    return () => {
      live = false;
    };
  }, []);
  return brand;
}

/** Forget the cached brand — after saving it in Settings. */
export function refreshBrand() {
  loading = null;
  cached = null;
  return load();
}
