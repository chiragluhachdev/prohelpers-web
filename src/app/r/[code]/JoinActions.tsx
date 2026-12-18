"use client";

import { useState } from "react";


/**
 * Where the button goes: the link set in the admin panel (Settings → App
 * download link), else the build-time env. A Play link carries the code as the
 * install referrer.
 *
 * There is no Play Store fallback any more: the app is not listed there yet,
 * so sending people to it showed "Item not found". With no link set the page
 * says so instead of opening a dead end.
 */
function downloadUrl(code: string, configured: string) {
  const base = configured || process.env.NEXT_PUBLIC_APP_DOWNLOAD_URL || "";
  if (!base) return "";
  if (!code || !/play\.google\.com/.test(base)) return base;
  const sep = base.includes("?") ? "&" : "?";
  return `${base}${sep}referrer=${encodeURIComponent(`ref=${code}`)}`;
}

export function JoinActions({ code, downloadUrl: configured = "" }: { code: string; downloadUrl?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // Clipboard blocked (some in-app browsers): the code is on screen to type.
    }
  }

  const href = downloadUrl(code, configured);
  return (
    <div className="mt-6 grid gap-2.5">
      {href ? (
        <a
          href={href}
          onClick={() => void copy()}
          className="flex h-11 items-center justify-center rounded-[10px] bg-forest-700 text-sm font-semibold text-white hover:bg-forest-800"
        >
          Download the app
        </a>
      ) : (
        <p className="rounded-[10px] bg-sunken px-3 py-2.5 text-center text-sm text-ink-soft">
          The download link is not ready yet — ask the person who shared this to send you the app.
        </p>
      )}
      {code && (
        <a
          href={`prohelper://referral?code=${encodeURIComponent(code)}`}
          className="flex h-11 items-center justify-center rounded-[10px] border border-line-strong text-sm font-semibold text-ink hover:bg-sunken"
        >
          I already have the app — open it
        </a>
      )}
      {code && (
        <button type="button" onClick={() => void copy()} className="mt-1 text-xs font-medium text-forest-700">
          {copied ? "Code copied ✓" : "Copy code"}
        </button>
      )}
    </div>
  );
}
