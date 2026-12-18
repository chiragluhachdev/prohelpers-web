"use client";

import { Suspense, useState } from "react";
import { useApi } from "@/lib/useApi";
import { api } from "@/lib/api";
import { relative, rupees } from "@/lib/format";
import { apiQuery, useFilters } from "@/lib/useFilters";
import { useColumns } from "@/lib/useColumns";
import {
  Button, Card, Cell, EmptyState, ErrorNote, Field,
  Modal, PageHeader, Row, Spinner, StatusBadge, Table,
  SkeletonRows, Input, Textarea,
} from "@/components/ui";
import { FilterBar, Pagination, SelectFilter } from "@/components/filters";
import { ExportButton, fetchAllPages } from "@/components/export";

type RedemptionRequest = {
  id: string;
  userId: { id: string; name: string; phone: string; role?: string };
  /** Who asked: customers, helpers and partners can all withdraw. */
  role?: string;
  amount: number;
  /** How much came out of referral balance, and how much out of money owed to a helper. */
  referralAmount?: number;
  payoutAmount?: number;
  paymentDetails: string;
  status: string;
  createdAt: string;
  rejectionReason?: string;
  processedBy?: { id: string; name: string };
};

type Payload = {
  requests: RedemptionRequest[]; total: number; page: number; pages?: number; limit?: number; pending?: number;
};

const ROLE_LABEL: Record<string, string> = { customer: "Customer", helper: "Helper", partner: "Partner" };

const DEFAULTS = { status: "", page: "1" };

function RedemptionsView() {
  const { values: f, set, reset, activeCount } = useFilters(DEFAULTS);
  const { data, error, loading, reload } = useApi<Payload>(`/api/admin/redemptions?${apiQuery({ ...f, limit: "50" })}`);

  const { isVisible, ColumnToggle } = useColumns("admin_redemptions", [
    { id: "date", label: "Date" },
    { id: "partner", label: "Person" },
    { id: "amount", label: "Amount" },
    { id: "details", label: "Details" },
    { id: "status", label: "Status" },
  ]);

  const [target, setTarget] = useState<RedemptionRequest | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  async function handleRequest(status: 'PAID' | 'REJECTED') {
    if (!target) return;
    setBusy(true);
    setActionError("");
    try {
      await api(`/api/admin/redemptions/${target.id}`, { 
        method: "PUT", 
        body: { status, rejectionReason: status === 'REJECTED' ? rejectionReason : undefined } 
      });
      await reload();
      setTarget(null);
      setRejecting(false);
      setRejectionReason("");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  }

  const pages = data ? data.pages ?? Math.max(1, Math.ceil(data.total / (data.limit || 50))) : 1;

  return (
    <>
      <PageHeader
        title="Withdrawals"
        subtitle="Customers, helpers and partners asking for their balance on UPI. Send the money, then mark it paid — or reject it with a reason they will see."
      />

      <FilterBar
        activeCount={activeCount}
        onReset={reset}
        summary={data ? `${data.total} request${data.total === 1 ? "" : "s"}${data.pending ? ` · ${data.pending} waiting` : ""}` : undefined}
        actions={
          <div className="flex items-center gap-2">
            <ExportButton<RedemptionRequest>
              filename="withdrawals"
              load={() => fetchAllPages<RedemptionRequest>(`/api/admin/redemptions?${apiQuery({ ...f })}`, "requests")}
              columns={[
                { label: "Date", value: (r) => r.createdAt },
                { label: "Name", value: (r) => r.userId?.name },
                { label: "Phone", value: (r) => r.userId?.phone },
                { label: "Role", value: (r) => ROLE_LABEL[r.role || ""] || r.role },
                { label: "Amount", value: (r) => r.amount },
                { label: "From referral", value: (r) => r.referralAmount ?? r.amount },
                { label: "From money owed", value: (r) => r.payoutAmount ?? 0 },
                { label: "Send to", value: (r) => r.paymentDetails },
                { label: "Status", value: (r) => r.status },
                { label: "Rejection reason", value: (r) => r.rejectionReason },
              ]}
            />
            <ColumnToggle />
          </div>
        }
      >
        <SelectFilter
          label="Status"
          value={f.status}
          onChange={(status) => set({ status })}
          options={[
            { value: "", label: "All" },
            { value: "PROCESSING", label: "Processing" },
            { value: "PAID", label: "Paid" },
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
            title="No requests match"
            body={activeCount ? "Try clearing the filters." : "When anyone asks to withdraw, it appears here."}
          />
        ) : (
          <Table head={[
            isVisible("date") && "Date",
            isVisible("partner") && "Person",
            isVisible("amount") && "Amount",
            isVisible("details") && "Details",
            isVisible("status") && "Status",
            ""
          ].filter(Boolean)}>
            {data.requests.map((r) => (
              <Row key={r.id}>
                {isVisible("date") && <Cell className="whitespace-nowrap text-[13px] text-ink-muted">{relative(r.createdAt)}</Cell>}
                {isVisible("partner") && (
                  <Cell>
                    <div className="leading-tight">
                      <p className="font-medium text-ink">{r.userId?.name || "Unknown"}</p>
                      <p className="text-[13px] text-ink-soft">
                        {r.userId?.phone}
                        {r.role ? ` · ${ROLE_LABEL[r.role] || r.role}` : ""}
                      </p>
                    </div>
                  </Cell>
                )}
                {isVisible("amount") && (
                  <Cell className="tabular">
                    <p className="font-medium">{rupees(r.amount)}</p>
                    {(r.payoutAmount ?? 0) > 0 && (
                      <p className="text-[12px] text-ink-muted">
                        {rupees(r.payoutAmount || 0)} owed to helper{(r.referralAmount ?? 0) > 0 ? ` + ${rupees(r.referralAmount || 0)} referral` : ""}
                      </p>
                    )}
                    {r.status === "REJECTED" && r.rejectionReason && (
                      <p className="text-[12px] text-rose-ink">Reason: {r.rejectionReason}</p>
                    )}
                  </Cell>
                )}
                {isVisible("details") && <Cell><span className="block text-sm font-mono max-w-[200px] truncate" title={r.paymentDetails}>{r.paymentDetails}</span></Cell>}
                {isVisible("status") && <Cell><StatusBadge status={r.status} /></Cell>}
                <Cell className="text-right">
                  {r.status === "PROCESSING" && (
                    <Button size="sm" variant="secondary" onClick={() => { setTarget(r); setRejecting(false); }}>
                      Review
                    </Button>
                  )}
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>

      {data && (
        <Pagination page={data.page} pages={pages} total={data.total} noun="requests" onPage={(p) => set({ page: String(p) })} />
      )}

      <Modal open={Boolean(target)} title="Review withdrawal" onClose={() => { setTarget(null); setRejecting(false); }}>
        <div className="grid gap-4">
          {actionError && <ErrorNote>{actionError}</ErrorNote>}
          
          <div className="rounded-lg bg-sunken p-4 text-sm">
            <div className="mb-2 flex justify-between">
              <span className="text-ink-soft">{ROLE_LABEL[target?.role || ""] || "Person"}</span>
              <span className="font-medium text-ink">{target?.userId?.name} ({target?.userId?.phone})</span>
            </div>
            <div className="mb-2 flex justify-between">
              <span className="text-ink-soft">Amount</span>
              <span className="font-medium text-ink">{rupees(target?.amount || 0)}</span>
            </div>
            {(target?.payoutAmount ?? 0) > 0 && (
              <div className="mb-2 flex justify-between">
                <span className="text-ink-soft">Made up of</span>
                <span className="text-ink">
                  {rupees(target?.payoutAmount || 0)} Pro Helper owed them
                  {(target?.referralAmount ?? 0) > 0 ? ` + ${rupees(target?.referralAmount || 0)} referral balance` : ""}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-ink-soft">Payment Details</span>
              <span className="font-mono text-ink text-right">{target?.paymentDetails}</span>
            </div>
          </div>

          {rejecting ? (
            <>
              <Field label="Reason for rejection — they will see this in the app">
                <Textarea value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} placeholder="e.g. UPI ID is not valid — please check it and try again" />
              </Field>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setRejecting(false)}>Back</Button>
                <Button variant="danger" disabled={busy || rejectionReason.trim().length < 3} onClick={() => handleRequest('REJECTED')}>
                  {busy ? "Rejecting…" : "Confirm Rejection"}
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-ink-soft">
                Send the money to the UPI ID above, then mark it paid. They get a notification either way, and a rejected withdrawal goes back into their balance.
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => setRejecting(true)}>Reject</Button>
                <Button disabled={busy} onClick={() => handleRequest('PAID')}>
                  {busy ? "Updating…" : "Mark as Paid"}
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}

export default function RedemptionsPage() {
  return (
    <Suspense fallback={<Spinner label="Loading requests" />}>
      <RedemptionsView />
    </Suspense>
  );
}
