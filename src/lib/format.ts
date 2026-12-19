/**
 * ₹1,234 — or ₹1,234.50 when there are paise. Whole rupees used to be forced
 * everywhere, so ₹44.02 owed showed as ₹44 and finance figures looked rounded.
 */
export const rupees = (n: number | undefined | null, withPaise = false) => {
  const v = Number(n ?? 0);
  const paise = withPaise || Math.round(Math.abs(v) * 100) % 100 !== 0;
  return `${v < 0 ? "−" : ""}₹${Math.abs(v).toLocaleString("en-IN", {
    minimumFractionDigits: paise ? 2 : 0,
    maximumFractionDigits: paise ? 2 : 0,
  })}`;
};

export const shortDate = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—";

export const dateTime = (d?: string | Date | null) =>
  d
    ? new Date(d).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      })
    : "—";

export const timeOnly = (d?: string | Date | null) =>
  d ? new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }) : "—";

/** "3 minutes ago", "in 2 days" — for timelines and queues. */
export function relative(d?: string | Date | null) {
  if (!d) return "—";
  const diff = new Date(d).getTime() - Date.now();
  const abs = Math.abs(diff);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86_400_000],
    ["hour", 3_600_000],
    ["minute", 60_000],
    ["second", 1000],
  ];
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  for (const [unit, ms] of units) {
    if (abs >= ms || unit === "second") return rtf.format(Math.round(diff / ms), unit);
  }
  return "—";
}

export const initials = (name?: string) =>
  (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

export const titleCase = (s?: string) =>
  (s || "").toLowerCase().replace(/_/g, " ").replace(/(^|\s)\S/g, (c) => c.toUpperCase());
