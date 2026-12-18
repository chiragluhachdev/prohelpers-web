"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useApi } from "@/lib/useApi";
import { dateTime, relative, rupees, titleCase } from "@/lib/format";
import { ExportButton } from "@/components/export";
import {
  Avatar, Badge, Card, Cell, EmptyState, ErrorNote, PageHeader, Row, SectionTitle, Spinner, Stat, StatusBadge, Table,
} from "@/components/ui";

type Detail = {
  partner: {
    id: string; name: string; phone: string; status: string; blockReason?: string; photoUrl?: string;
    createdAt: string; referralCode: string; balance: number;
  };
  accounts: { id: string; role: string; name: string; createdAt: string }[];
  totals: { referrals: number; successful: number; earned: number; withdrawn: number; pendingWithdrawals: number };
  referred: {
    id: string; name: string; phone: string; role: string; status: string; joinedAt: string; qualified: boolean; reward: number;
  }[];
  ledger: { id: string; txnId: string; type: string; amount: number; note: string; name: string; at: string }[];
  withdrawals: {
    id: string; amount: number; paymentDetails: string; status: string; rejectionReason: string; createdAt: string; processedAt: string | null;
  }[];
};

const TYPE_LABEL: Record<string, string> = {
  HELPER_REFERRAL_REWARD: "Referral reward (helper joined)",
  CUSTOMER_REFERRAL_REWARD: "Referral reward (customer joined)",
  HELPER_JOINING_BONUS: "Joining bonus",
  CUSTOMER_JOINING_BONUS: "Joining bonus",
  BOOKING_REDEMPTION: "Used on a booking",
  BOOKING_REFUND: "Booking refund",
  DUES_SETTLEMENT: "Paid helper dues",
  PARTNER_REDEMPTION: "Withdrawal",
};

/** Where a person's own page is, by role. */
const accountHref = (role: string, id: string) =>
  role === "customer" ? `/admin/customers/${id}` : role === "helper" ? `/admin/helpers/${id}` : role === "partner" ? `/admin/partners/${id}` : "";

export default function PartnerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading } = useApi<Detail>(`/api/admin/partners/${id}`);

  if (loading) return <Spinner label="Loading partner" />;
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!data) return <ErrorNote>This partner no longer exists.</ErrorNote>;

  const { partner, totals, referred, ledger, withdrawals, accounts } = data;
  const others = accounts.filter((a) => a.id !== partner.id);

  return (
    <>
      <Link href="/admin/partners" className="mb-4 inline-block text-[13px] font-medium text-ink-muted hover:text-ink">
        ← All partners
      </Link>

      <PageHeader
        title={partner.name || "Partner"}
        subtitle={`${partner.phone} · joined ${relative(partner.createdAt)}`}
        action={<StatusBadge status={partner.status} />}
      />

      <div className="mb-5 flex flex-wrap items-center gap-4 rounded-[12px] border border-line bg-surface p-4">
        <Avatar name={partner.name} src={partner.photoUrl} size={48} />
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-ink-muted">Referral code</p>
          <p className="font-mono text-lg font-semibold tracking-widest">{partner.referralCode || "—"}</p>
        </div>
        {others.length > 0 && (
          <div className="ml-auto text-[13px] text-ink-soft">
            Same number is also:{" "}
            {others.map((a, i) => (
              <span key={a.id}>
                {i > 0 && ", "}
                <Link href={accountHref(a.role, a.id)} className="font-medium text-forest-700 hover:underline">
                  {titleCase(a.role)}
                </Link>
              </span>
            ))}
          </div>
        )}
        {partner.status === "blocked" && partner.blockReason && <p className="w-full text-[13px] text-rose-ink">Blocked: {partner.blockReason}</p>}
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Balance" value={rupees(partner.balance)} tone="green" />
        <Stat label="People referred" value={String(totals.referrals)} sub={`${totals.successful} finished a first booking`} />
        <Stat label="Earned" value={rupees(totals.earned)} />
        <Stat label="Withdrawn" value={rupees(totals.withdrawn)} />
        <Stat label="Waiting to send" value={rupees(totals.pendingWithdrawals)} tone={totals.pendingWithdrawals > 0 ? "amber" : undefined} />
      </div>

      {/* ---------------------------------------------------- people referred */}
      <div className="mb-3 flex items-start justify-between gap-3">
        <SectionTitle title="People who joined with this code" />
        <ExportButton
          filename={`partner-${partner.referralCode || partner.id}-referrals`}
          rows={referred}
          columns={[
            { label: "Name", value: (r) => r.name },
            { label: "Phone", value: (r) => r.phone },
            { label: "Joined as", value: (r) => r.role },
            { label: "Joined", value: (r) => r.joinedAt },
            { label: "First booking done", value: (r) => (r.qualified ? "Yes" : "No") },
            { label: "Reward", value: (r) => r.reward },
          ]}
        />
      </div>
      <Card padded={false}>
        {referred.length === 0 ? (
          <EmptyState title="Nobody yet" body="People who sign up with this code appear here." />
        ) : (
          <Table head={["Name", "Joined as", "Joined", "First booking", "Reward"]}>
            {referred.map((r) => (
              <Row key={r.id}>
                <Cell>
                  {accountHref(r.role, r.id) ? (
                    <Link href={accountHref(r.role, r.id)} className="font-medium text-forest-700 hover:underline">{r.name || "—"}</Link>
                  ) : (
                    <span className="font-medium">{r.name || "—"}</span>
                  )}
                  <p className="text-xs text-ink-muted">{r.phone}</p>
                </Cell>
                <Cell className="text-[13px]">{titleCase(r.role)}</Cell>
                <Cell className="whitespace-nowrap text-[13px] text-ink-muted">{dateTime(r.joinedAt)}</Cell>
                <Cell>{r.qualified ? <Badge tone="green">Done</Badge> : <Badge tone="slate">Not yet</Badge>}</Cell>
                <Cell className="tabular font-medium">{r.qualified ? rupees(r.reward) : "—"}</Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>

      {/* --------------------------------------------------------- withdrawals */}
      <div className="mb-3 mt-6 flex items-start justify-between gap-3">
        <SectionTitle title="Withdrawals" />
        <Link href="/admin/redemptions?status=PROCESSING" className="text-[13px] font-medium text-forest-700 hover:underline">
          Open the Withdrawals page →
        </Link>
      </div>
      <Card padded={false}>
        {withdrawals.length === 0 ? (
          <EmptyState title="No withdrawals" body="When they ask for their balance on UPI, it shows here." />
        ) : (
          <Table head={["Asked", "Amount", "Send to", "Status"]}>
            {withdrawals.map((w) => (
              <Row key={w.id}>
                <Cell className="whitespace-nowrap text-[13px] text-ink-muted">{dateTime(w.createdAt)}</Cell>
                <Cell className="tabular font-medium">{rupees(w.amount)}</Cell>
                <Cell className="font-mono text-[13px]">{w.paymentDetails}</Cell>
                <Cell>
                  <StatusBadge status={w.status} />
                  {w.status === "REJECTED" && w.rejectionReason && <p className="mt-1 text-xs text-rose-ink">{w.rejectionReason}</p>}
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>

      {/* -------------------------------------------------------------- ledger */}
      <div className="mb-3 mt-6 flex items-start justify-between gap-3">
        <SectionTitle title="Referral transactions" />
        <ExportButton
          filename={`partner-${partner.referralCode || partner.id}-transactions`}
          rows={ledger}
          columns={[
            { label: "Date", value: (r) => r.at },
            { label: "Transaction ID", value: (r) => r.txnId },
            { label: "Type", value: (r) => TYPE_LABEL[r.type] || r.type },
            { label: "Person", value: (r) => r.name },
            { label: "Note", value: (r) => r.note },
            { label: "Amount", value: (r) => r.amount },
          ]}
        />
      </div>
      <Card padded={false}>
        {ledger.length === 0 ? (
          <EmptyState title="No transactions" body="Rewards, bonuses and withdrawals appear here." />
        ) : (
          <Table head={["Date", "What", "Amount"]}>
            {ledger.map((r) => (
              <Row key={r.id}>
                <Cell className="whitespace-nowrap text-[13px] text-ink-muted">{dateTime(r.at)}</Cell>
                <Cell>
                  <p className="text-[13px] font-medium text-ink">
                    {TYPE_LABEL[r.type] || r.type}
                    {r.name ? ` — ${r.name}` : ""}
                  </p>
                  {r.note && <p className="text-xs text-ink-muted">{r.note}</p>}
                </Cell>
                <Cell className={`tabular whitespace-nowrap font-semibold ${r.amount < 0 ? "text-ink" : "text-forest-700"}`}>
                  {r.amount < 0 ? "−" : "+"}
                  {rupees(Math.abs(r.amount))}
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
