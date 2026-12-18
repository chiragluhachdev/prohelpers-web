"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui";

export type ExportColumn<T> = { label: string; value: (row: T) => unknown };

/** One CSV cell: quoted when it has to be, so commas and line breaks in names stay in their column. */
function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv<T>(rows: T[], columns: ExportColumn<T>[]): string {
  const head = columns.map((c) => cell(c.label)).join(",");
  const body = rows.map((r) => columns.map((c) => cell(c.value(r))).join(","));
  // The byte-order mark makes Excel read ₹ and Hindi names correctly.
  return "﻿" + [head, ...body].join("\r\n");
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Every page of a list endpoint, with the filters on screen. Lists answer
 * `{ [key]: rows, pages }`; this keeps asking until it has them all (capped,
 * so a mistake can never pull a million rows into the browser).
 */
export async function fetchAllPages<T>(path: string, key: string, { limit = 100, maxPages = 100 } = {}): Promise<T[]> {
  const out: T[] = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const u = new URL(path, "http://local");
    u.searchParams.set("page", String(page));
    u.searchParams.set("limit", String(limit));
    const res = await api<Record<string, unknown>>(`${u.pathname}${u.search}`);
    const rows = (res[key] as T[]) || [];
    out.push(...rows);
    // Some lists send `pages`, some only `total`.
    const pages = Number(res.pages) || Math.ceil(Number(res.total) / limit) || 1;
    if (page >= pages || !rows.length) break;
  }
  return out;
}

/**
 * "Export" for any admin table: fetches what the table shows (every page,
 * same filters), and downloads it as a CSV that opens in Excel or Sheets.
 */
export function ExportButton<T>({
  filename,
  columns,
  rows,
  load,
}: {
  filename: string;
  columns: ExportColumn<T>[];
  /** Rows already on screen — for tables that are not paginated. */
  rows?: T[];
  /** Or a loader for every page. */
  load?: () => Promise<T[]>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    setBusy(true);
    setError("");
    try {
      const data = load ? await load() : rows || [];
      downloadCsv(filename, toCsv(data, columns));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      {error && <span className="text-[12px] text-rose-ink">{error}</span>}
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run()} title="Download as CSV (opens in Excel)">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" />
        </svg>
        {busy ? "Exporting…" : "Export"}
      </Button>
    </span>
  );
}
