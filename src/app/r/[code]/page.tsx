import type { Metadata } from "next";
import { JoinActions } from "./JoinActions";

/*
 * Where a referral QR code lands: prohelpers.in/r/HIM001.
 *
 * The page's one job is to get the app installed with the code attached. The
 * Play Store link carries it as the install referrer, which the app reads on
 * first launch; tapping download also copies it, for an APK installed outside
 * the store; and "Open the app" hands it straight to an app already installed.
 */

const CODE_RE = /^([A-Z]{3}\d{3,5}|[A-Z0-9]{6})$/;

type Rates = { customer: number; helper: number };
type InviteConfig = { welcome: Rates | null; downloadUrl: string };

/** The joining bonuses and the download link, as the admin has set them. */
async function inviteConfig(): Promise<InviteConfig> {
  const api = (process.env.NEXT_PUBLIC_API_URL || "https://prohelperbackend-production.up.railway.app").replace(/\/+$/, "");
  try {
    const res = await fetch(`${api}/api/app-config`, { next: { revalidate: 300 } });
    if (!res.ok) throw new Error(String(res.status));
    const cfg = await res.json();
    const welcome = cfg?.referral?.enabled ? cfg.referral.welcome : null;
    return { welcome: welcome ?? null, downloadUrl: String(cfg?.appDownloadUrl || "") };
  } catch {
    return { welcome: null, downloadUrl: "" };
  }
}

export const metadata: Metadata = {
  title: "Join Pro Helper",
  description: "Trusted home help in your society — join with a referral code.",
};

export default async function ReferralLanding({ params }: { params: Promise<{ code: string }> }) {
  const raw = decodeURIComponent((await params).code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const code = CODE_RE.test(raw) ? raw : "";
  const { welcome, downloadUrl } = await inviteConfig();

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 text-center shadow-sm">
        <img src="/logo.png" alt="Pro Helper" className="mx-auto h-14 w-14 rounded-xl" />
        <h1 className="mt-4 text-xl font-semibold text-ink">You&apos;re invited to Pro Helper</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Trusted, verified home help in your society — or find work near you as a helper.
        </p>

        {code ? (
          <>
            <p className="mt-6 text-xs font-medium uppercase tracking-wider text-ink-muted">Your referral code</p>
            <p className="mt-1 font-mono text-3xl font-bold tracking-[0.2em] text-forest-700">{code}</p>
            <p className="mt-2 text-xs text-ink-muted">It fills in by itself when you sign up from this page.</p>
            {welcome && (welcome.customer > 0 || welcome.helper > 0) && (
              <div className="mt-5 grid grid-cols-2 gap-2 text-left">
                <div className="rounded-xl border border-line bg-sunken p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Join as a customer</p>
                  <p className="mt-1 text-lg font-bold text-forest-700">₹{welcome.customer}</p>
                  <p className="text-xs text-ink-muted">joining bonus, to use on your bookings</p>
                </div>
                <div className="rounded-xl border border-line bg-sunken p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Join as a helper</p>
                  <p className="mt-1 text-lg font-bold text-forest-700">₹{welcome.helper}</p>
                  <p className="text-xs text-ink-muted">joining bonus, after your first job</p>
                </div>
              </div>
            )}
            <JoinActions code={code} downloadUrl={downloadUrl} />
          </>
        ) : (
          <>
            <p className="mt-6 text-sm text-ink-soft">This invite link looks incomplete, but you can still join.</p>
            <JoinActions code="" downloadUrl={downloadUrl} />
          </>
        )}
      </div>
    </main>
  );
}
