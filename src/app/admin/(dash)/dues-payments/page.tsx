"use client";

import { Suspense, useState } from "react";
import { useApi } from "@/lib/useApi";
import { api } from "@/lib/api";
import { relative, rupees } from "@/lib/format";
import { apiQuery, useFilters } from "@/lib/useFilters";
import {
  Button, Card, Cell, EmptyState, ErrorNote, Field, Input,
  Modal, PageHeader, Row, Spinner, StatusBadge, Table, SkeletonRows, Textarea,
} from "@/components/ui";
import { FilterBar, Pagination, SelectFilter } from "@/components/filters";
import { ExportButton, fetchAllPages } from "@/components/export";

type DuesRequest = {
  id: string;
  helper: { id: string; name: string; phone: string } | null;
  owedNow: number;
  amount: number;
  approvedAmount: number | null;
  method: "UPI" | "CASH";
  reference: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "PROCESSING_LOCK";
  rejectionReason: string;
  processedBy: string;
  createdAt: string;
  processedAt?: string;
};

type Payload = { requests: DuesRequest[]; pending: number; total: number; page: number; pages: number };

const DEFAULTS = { status: "PENDING", page: "1" };

/*
 * Helpers report "I've paid" from the app — by UPI to Pro Helper's ID (older
 * reports may say cash). Check the money arrived (bank / UPI app), then
 * approve: the amount you confirm comes off what they owe. If only part
 * arrived, approve that part; if more arrived than they owe, approve all of
 * it — the extra is owed back to them and they can withdraw it.
 */
function DuesPaymentsView() {
  const { values: f, set, reset, activeCount } = useFilters(DEFAULTS);
  const { data, error, loading, reload } = useApi<Payload>(`/api/admin/dues-payments?${apiQuery({ ...f, limit: "50" })}`);

  const [target, setTarget] = useState<DuesRequest | null>(null);
  const [amount, setAmount] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  function open(r: DuesRequest) {
    setTarget(r);
    setAmount(String(r.amount));
    setRejecting(false);
    setReason("");
    setActionError("");
  }

  async function review(status: "APPROVED" | "REJECTED") {
    if (!target) return;
    setBusy(true);
    setActionError("");
    try {
      await api(`/api/admin/dues-payments/${target.id}`, {
        method: "PUT",
        body: status === "APPROVED" ? { status, amount: Number(amount) } : { status, reason },
      });
      setTarget(null);
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  }

  const n = Number(amount);
  const amountOk = n > 0 && target != null;

  return (
    <>
      <PageHeader
        title="Dues payments"
        subtitle="Helpers who say they've paid what they owe. Check the money arrived, then approve it."
      />

      <FilterBar
        activeCount={activeCount}
        onReset={reset}
        summary={data ? `${data.total} payment${data.total === 1 ? "" : "s"}${data.pending ? ` · ${data.pending} waiting` : ""}` : undefined}
        actions={
          <ExportButton<DuesRequest>
            filename="dues-payments"
            load={() => fetchAllPages<DuesRequest>(`/api/admin/dues-payments?${apiQuery({ ...f })}`, "requests")}
            columns={[
              { label: "Reported", value: (r) => r.createdAt },
              { label: "Helper", value: (r) => r.helper?.name },
              { label: "Phone", value: (r) => r.helper?.phone },
              { label: "Says paid", value: (r) => r.amount },
              { label: "Confirmed", value: (r) => r.approvedAmount },
              { label: "Method", value: (r) => r.method },
              { label: "Transaction ID", value: (r) => r.reference },
              { label: "Owes now", value: (r) => r.owedNow },
              { label: "Status", value: (r) => r.status },
              { label: "Reason", value: (r) => r.rejectionReason },
              { label: "Reviewed by", value: (r) => r.processedBy },
            ]}
          />
        }
      >
        <SelectFilter
          label="Status"
          value={f.status}
          onChange={(status) => set({ status, page: "1" })}
          options={[
            { value: "", label: "All" },
            { value: "PENDING", label: "Waiting" },
            { value: "APPROVED", label: "Approved" },
            { value: "REJECTED", label: "Rejected" },
          ]}
        />
      </FilterBar>

      {error && <ErrorNote>{error}</ErrorNote>}

      <Card padded={false}>
        {loading ? (
          <SkeletonRows rows={6} cols={6} />
        ) : !data?.requests.length ? (
          <EmptyState
            title={f.status === "PENDING" ? "Nothing waiting" : "No payments match"}
            body="When a helper reports paying their dues in the app, it appears here."
          />
        ) : (
          <Table head={["Reported", "Helper", "Paid", "Method / ref", "Owes now", "Status", ""]}>
            {data.requests.map((r) => (
              <Row key={r.id}>
                <Cell className="whitespace-nowrap text-[13px] text-ink-muted">{relative(r.createdAt)}</Cell>
                <Cell>
                  <p className="font-medium text-ink">{r.helper?.name || "Unknown"}</p>
                  <p className="text-[13px] text-ink-soft">{r.helper?.phone}</p>
                </Cell>
                <Cell className="tabular font-medium">
                  {rupees(r.amount)}
                  {r.approvedAmount != null && r.approvedAmount !== r.amount && (
                    <p className="text-xs text-ink-muted">{rupees(r.approvedAmount)} confirmed</p>
                  )}
                </Cell>
                <Cell>
                  <p className="text-[13px] text-ink">{r.method === "CASH" ? "Cash" : "UPI"}</p>
                  {r.reference && <p className="font-mono text-xs text-ink-soft">{r.reference}</p>}
                </Cell>
                <Cell className="tabular">{rupees(r.owedNow)}</Cell>
                <Cell>
                  <StatusBadge status={r.status === "PENDING" ? "PENDING" : r.status} label={r.status === "PENDING" ? "Waiting" : undefined} />
                  {r.rejectionReason && <p className="mt-1 max-w-[180px] text-xs text-ink-muted">{r.rejectionReason}</p>}
                </Cell>
                <Cell className="text-right">
                  {r.status === "PENDING" && (
                    <Button size="sm" variant="secondary" onClick={() => open(r)}>Review</Button>
                  )}
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>

      {data && (
        <Pagination page={data.page} pages={data.pages} total={data.total} noun="payments" onPage={(p) => set({ page: String(p) })} />
      )}

      <Modal open={Boolean(target)} title="Confirm a dues payment" onClose={() => setTarget(null)}>
        <div className="grid gap-4">
          {actionError && <ErrorNote>{actionError}</ErrorNote>}

          <div className="grid gap-2 rounded-lg bg-sunken p-4 text-sm">
            <div className="flex justify-between"><span className="text-ink-soft">Helper</span><span className="font-medium text-ink">{target?.helper?.name} ({target?.helper?.phone})</span></div>
            <div className="flex justify-between"><span className="text-ink-soft">Says they paid</span><span className="font-medium text-ink">{rupees(target?.amount || 0)}</span></div>
            <div className="flex justify-between"><span className="text-ink-soft">Method</span><span className="text-ink">{target?.method === "CASH" ? "Cash" : "UPI"}</span></div>
            {target?.reference && (
              <div className="flex justify-between"><span className="text-ink-soft">Transaction ID</span><span className="font-mono text-ink">{target.reference}</span></div>
            )}
            <div className="flex justify-between"><span className="text-ink-soft">Owes right now</span><span className="font-medium text-ink">{rupees(target?.owedNow || 0)}</span></div>
          </div>

          {rejecting ? (
            <>
              <Field label="Why it can't be confirmed (the helper sees this)">
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. No payment with this transaction ID arrived" />
              </Field>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setRejecting(false)}>Back</Button>
                <Button variant="danger" disabled={busy} onClick={() => review("REJECTED")}>
                  {busy ? "Rejecting…" : "Reject payment"}
                </Button>
              </div>
            </>
          ) : (
            <>
              <Field
                label="Amount received"
                hint="Check your bank or UPI app first. If less arrived than they said, enter what actually arrived."
              >
                <Input type="number" inputMode="decimal" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
              </Field>
              {target && n > target.owedNow && (
                <p className="text-xs text-ink-soft">
                  They owe {rupees(target.owedNow)} now. {rupees(Math.round((n - target.owedNow) * 100) / 100)} more than that arrived — it will be
                  shown as money Pro Helper owes them, and they can withdraw it.
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => setRejecting(true)}>Reject</Button>
                <Button disabled={busy || !amountOk} onClick={() => review("APPROVED")}>
                  {busy ? "Saving…" : `Approve ${amountOk ? rupees(n) : ""}`}
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}

export default function DuesPaymentsPage() {
  return (
    <Suspense fallback={<Spinner label="Loading payments" />}>
      <DuesPaymentsView />
    </Suspense>
  );
}
