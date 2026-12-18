"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { rupees, titleCase } from "@/lib/format";
import { FilterBar, SearchFilter, SelectFilter } from "@/components/filters";
import { QuestionEditor, type ServiceOption } from "@/components/QuestionEditor";
import {
  Badge, Button, Card, Cell, EmptyState, ErrorNote, Field, Input,
  Modal, PageHeader, Row, Select, SkeletonRows, Table, Textarea, Toggle,
} from "@/components/ui";
import { ExportButton } from "@/components/export";

export type { ServiceOption } from "@/components/QuestionEditor";

type Service = {
  _id: string;
  options?: ServiceOption[];
  optionsEnabled?: boolean;
  code: string;
  name: string;
  category: string;
  description: string;
  icon: string;
  basePrice: number;
  inclusions?: string[];
  keywords?: string[];
  durationLabel: string;
  defaultDurationMins: number;
  sortOrder: number;
  active: boolean;
};

type Draft = Partial<Service> & { code?: string };
type CategoryRow = { _id: string; name: string; active: boolean; comingSoon?: boolean };

export default function ServicesPage() {
  const { data, error, loading, reload } = useApi<{ services: Service[] }>("/api/admin/services");
  // A service is filed under one of these — the same tiles the customer app shows.
  const { data: categoryRows } = useApi<CategoryRow[]>("/api/admin/categories");
  const categoryList = categoryRows ?? [];
  const isCategory = (name?: string) =>
    !!name && categoryList.some((c) => c.name.toLowerCase() === name.toLowerCase());

  const [editing, setEditing] = useState<Service | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState("");
  const [formError, setFormError] = useState("");

  /* The questions live in their own dialog: they are a list with their own
     rules, not another field on the service form. */
  const [optionsFor, setOptionsFor] = useState<Service | null>(null);
  const [optDraft, setOptDraft] = useState<ServiceOption[]>([]);
  const [optEnabled, setOptEnabled] = useState(false);
  const [optError, setOptError] = useState("");

  useEffect(() => {
    if (optionsFor) {
      setOptDraft((optionsFor.options ?? []).map((o) => ({ ...o })));
      setOptEnabled(Boolean(optionsFor.optionsEnabled));
      setOptError("");
    }
  }, [optionsFor]);

  useEffect(() => {
    if (editing) setDraft({ ...editing });
  }, [editing]);

  const closeForm = () => {
    setEditing(null);
    setCreating(false);
    setDraft({});
    setFormError("");
  };

  async function save() {
    setBusy("save");
    setFormError("");
    try {
      if (creating) {
        await api("/api/admin/services", { method: "POST", body: draft });
      } else if (editing) {
        await api(`/api/admin/services/${editing.code}`, { method: "PATCH", body: draft });
      }
      await reload();
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy("");
    }
  }

  async function saveOptions() {
    if (!optionsFor) return;
    setBusy("options");
    setOptError("");
    try {
      await api(`/api/admin/services/${optionsFor.code}`, {
        method: "PATCH",
        body: { options: optDraft, optionsEnabled: optEnabled },
      });
      await reload();
      setOptionsFor(null);
    } catch (err) {
      setOptError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy("");
    }
  }

  async function toggleActive(s: Service) {
    setBusy(s.code);
    try {
      await api(`/api/admin/services/${s.code}`, { method: "PATCH", body: { active: !s.active } });
      await reload();
    } finally {
      setBusy("");
    }
  }

  const allServices = data?.services ?? [];
  const liveCount = allServices.filter((s) => s.active).length;

  // A handful of services, so they are filtered right here rather than on the server.
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [questions, setQuestions] = useState("");
  const [sort, setSort] = useState("order");
  const categories = [...new Set(allServices.map((s) => s.category).filter(Boolean))].sort();
  const needle = q.toLowerCase();
  const services = allServices
    .filter((s) =>
      !needle ||
      [s.name, s.code, s.description].some((v) => String(v || "").toLowerCase().includes(needle)),
    )
    .filter((s) => (status === "live" ? s.active : status === "retired" ? !s.active : true))
    .filter((s) => !category || s.category === category)
    .filter((s) => (questions === "on" ? s.optionsEnabled : questions === "off" ? !s.optionsEnabled : true))
    .sort((a, b) =>
      sort === "priceLow" ? a.basePrice - b.basePrice
        : sort === "priceHigh" ? b.basePrice - a.basePrice
          : sort === "name" ? a.name.localeCompare(b.name)
            : (a.sortOrder ?? 0) - (b.sortOrder ?? 0),
    );
  const activeFilters = [q, status, category, questions].filter(Boolean).length;

  return (
    <>
      <PageHeader
        title="Services"
        subtitle="The catalog both apps read. Edits go live on the next screen the customer opens — no app release needed."
        action={
          <Button
            onClick={() => {
              setCreating(true);
              setDraft({ icon: "🧹", category: categoryList[0]?.name ?? "", durationLabel: "1 - 2 hours", defaultDurationMins: 90 });
            }}
          >
            Add service
          </Button>
        }
      />

      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge tone="green">{liveCount} bookable</Badge>
        {allServices.length - liveCount > 0 && (
          <Badge tone="slate">{allServices.length - liveCount} retired</Badge>
        )}
      </div>

      <FilterBar
        activeCount={activeFilters}
        onReset={() => { setQ(""); setStatus(""); setCategory(""); setQuestions(""); }}
        summary={`${services.length} of ${allServices.length}`}
        actions={
          <ExportButton<Service>
            filename="services"
            rows={services}
            columns={[
              { label: "Code", value: (r) => r.code },
              { label: "Name", value: (r) => r.name },
              { label: "Category", value: (r) => r.category },
              { label: "Price", value: (r) => r.basePrice },
              { label: "Duration", value: (r) => r.durationLabel },
              { label: "Minutes", value: (r) => r.defaultDurationMins },
              { label: "Active", value: (r) => r.active ? "Yes" : "No" },
              { label: "Description", value: (r) => r.description },
              { label: "Includes", value: (r) => (r.inclusions || []).join("; ") },
              { label: "Keywords", value: (r) => (r.keywords || []).join(", ") },
              { label: "Order", value: (r) => r.sortOrder },
            ]}
          />
        }
      >
        <SearchFilter value={q} onChange={setQ} placeholder="Name, code or description…" />
        <SelectFilter
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "", label: "Any" },
            { value: "live", label: "Bookable" },
            { value: "retired", label: "Retired" },
          ]}
        />
        {categories.length > 1 && (
          <SelectFilter
            label="Category"
            value={category}
            onChange={setCategory}
            options={[{ value: "", label: "Any" }, ...categories.map((c) => ({ value: c, label: titleCase(c) }))]}
          />
        )}
        <SelectFilter
          label="Questions"
          value={questions}
          onChange={setQuestions}
          options={[
            { value: "", label: "Any" },
            { value: "on", label: "Switched on" },
            { value: "off", label: "Switched off" },
          ]}
        />
        <SelectFilter
          label="Sort"
          value={sort}
          neutral="order"
          onChange={setSort}
          options={[
            { value: "order", label: "Display order" },
            { value: "name", label: "Name A–Z" },
            { value: "priceLow", label: "Price: low to high" },
            { value: "priceHigh", label: "Price: high to low" },
          ]}
        />
      </FilterBar>

      <Card padded={false}>
        {loading ? (
          <SkeletonRows rows={6} cols={6} />
        ) : services.length === 0 ? (
          allServices.length === 0 ? (
            <EmptyState title="No services yet" body="Add the first service customers can book." />
          ) : (
            <EmptyState title="No services match" body="Try clearing a filter." />
          )
        ) : (
          <Table head={["Service", "Code", "Price", "Duration", "Questions", "Status", ""]}>
            {services.map((s) => (
              <Row key={s.code}>
                <Cell>
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] bg-sunken text-lg">
                      {s.icon}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium">{s.name}</p>
                      <p className="line-clamp-1 text-xs text-ink-muted">
                        {categoryRows && !isCategory(s.category) ? (
                          <span className="text-rose-600">Not in any category — edit to pick one</span>
                        ) : (
                          s.category
                        )}
                      </p>
                    </div>
                  </div>
                </Cell>
                <Cell>
                  <code className="rounded bg-sunken px-1.5 py-0.5 text-[12px] text-ink-soft">{s.code}</code>
                </Cell>
                <Cell className="tabular whitespace-nowrap font-semibold">{rupees(s.basePrice)}</Cell>
                <Cell className="whitespace-nowrap text-[13px] text-ink-soft">{s.durationLabel}</Cell>
                <Cell>
                  {s.optionsEnabled ? (
                    <Badge tone="sky">{(s.options ?? []).length} asked</Badge>
                  ) : (s.options ?? []).length ? (
                    <Badge tone="slate">{(s.options ?? []).length} off</Badge>
                  ) : (
                    <span className="text-[13px] text-ink-muted">—</span>
                  )}
                </Cell>
                <Cell>
                  <Badge tone={s.active ? "green" : "slate"}>{s.active ? "Bookable" : "Retired"}</Badge>
                </Cell>
                <Cell className="text-right">
                  <div className="flex justify-end gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => setEditing(s)}>
                      Edit
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setOptionsFor(s)}>
                      Questions
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy === s.code}
                      onClick={() => toggleActive(s)}
                    >
                      {s.active ? "Retire" : "Restore"}
                    </Button>
                  </div>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>

      <p className="mt-4 text-xs leading-relaxed text-ink-muted">
        Retiring a service hides it from new bookings. Past bookings keep the name and price they were
        created with, so historical revenue never changes retrospectively.
      </p>

      {/* ------------------------------------------------------- questions */}
      <Modal
        open={Boolean(optionsFor)}
        size="lg"
        title={`Questions for ${optionsFor?.name ?? ""}`}
        subtitle="Asked when a customer books this service, in their language. Each answer can add to the price and to how long the job takes — the app shows only what you set here."
        onClose={() => setOptionsFor(null)}
      >
        <div className="mb-4">
          <Toggle
            on={optEnabled}
            onChange={setOptEnabled}
            label="Ask these at checkout"
            help={
              optDraft.length === 0
                ? "Add a question first — there is nothing to ask yet."
                : "Off by default. While it is off the questions are kept but never shown, and nothing they price is charged."
            }
          />
        </div>

        <div className="max-h-[56vh] overflow-y-auto pr-1">
          <QuestionEditor options={optDraft} onChange={setOptDraft} />
        </div>

        {optError && <div className="mt-3"><ErrorNote>{optError}</ErrorNote></div>}

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setOptionsFor(null)}>Cancel</Button>
          <Button disabled={busy === "options"} onClick={saveOptions}>
            {busy === "options" ? "Saving…" : "Save questions"}
          </Button>
        </div>
      </Modal>

      {/* ------------------------------------------------------------ form */}
      <Modal
        open={Boolean(editing) || creating}
        title={creating ? "Add a service" : `Edit ${editing?.name ?? ""}`}
        onClose={closeForm}
      >
        <div className="grid gap-4">
          {formError && <ErrorNote>{formError}</ErrorNote>}

          <div className="grid grid-cols-[64px_1fr] gap-3">
            <Field label="Icon">
              <Input
                value={draft.icon ?? ""}
                maxLength={2}
                className="text-center text-lg"
                onChange={(e) => setDraft((d) => ({ ...d, icon: e.target.value }))}
              />
            </Field>
            <Field label="Name">
              <Input
                value={draft.name ?? ""}
                placeholder="Full Home Cleaning"
                onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
              />
            </Field>
          </div>

          {creating && (
            <Field label="Code" hint="Used by the app to identify this service. Cannot be changed later.">
              <Input
                value={draft.code ?? ""}
                placeholder="full_home"
                onChange={(e) => setDraft((d) => ({ ...d, code: e.target.value }))}
              />
            </Field>
          )}

          <Field label="Description">
            <Textarea
              rows={2}
              value={draft.description ?? ""}
              placeholder="What the customer gets for this price."
              onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
            />
          </Field>

          <Field
            label="What's included"
            hint="One line per item — this is the checklist the customer reads before booking."
          >
            <Textarea
              rows={6}
              value={(draft.inclusions ?? []).join("\n")}
              onChange={(e) =>
                setDraft((d) => ({ ...d, inclusions: e.target.value.split("\n") }))
              }
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Price" hint="Before fees, GST and surcharge.">
              <Input
                type="number"
                value={String(draft.basePrice ?? "")}
                onChange={(e) => setDraft((d) => ({ ...d, basePrice: Number(e.target.value) }))}
              />
            </Field>
            <Field label="Duration shown" hint="e.g. 2 - 4 hours">
              <Input
                value={draft.durationLabel ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, durationLabel: e.target.value }))}
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Slot length" hint="Minutes held in the helper's day.">
              <Input
                type="number"
                value={String(draft.defaultDurationMins ?? "")}
                onChange={(e) => setDraft((d) => ({ ...d, defaultDurationMins: Number(e.target.value) }))}
              />
            </Field>
            <Field
              label="Category"
              hint={
                categoryList.length === 0
                  ? "Add a category under Categories first."
                  : "Where the app lists it. Manage the list under Categories."
              }
            >
              <Select
                value={isCategory(draft.category) ? categoryList.find((c) => c.name.toLowerCase() === draft.category!.toLowerCase())!.name : draft.category ?? ""}
                onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}
              >
                {!isCategory(draft.category) && (
                  <option value={draft.category ?? ""} disabled>
                    {draft.category ? `${draft.category} (not a category — pick one)` : "Choose a category…"}
                  </option>
                )}
                {categoryList.map((c) => (
                  <option key={c._id} value={c.name}>
                    {c.name}
                    {!c.active ? " (hidden)" : c.comingSoon ? " (coming soon)" : ""}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field
            label="Search keywords"
            hint="Comma-separated words customers might search for, e.g. maid, bai, jhadu pocha. The name, category and checklist are already searched."
          >
            <Input
              value={(draft.keywords ?? []).join(", ")}
              placeholder="maid, bai, safai"
              onChange={(e) => setDraft((d) => ({ ...d, keywords: e.target.value.split(",").map((w) => w.trimStart()) }))}
            />
          </Field>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button variant="ghost" onClick={closeForm}>Cancel</Button>
            <Button disabled={busy === "save"} onClick={save}>
              {busy === "save" ? "Saving…" : creating ? "Add service" : "Save changes"}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
