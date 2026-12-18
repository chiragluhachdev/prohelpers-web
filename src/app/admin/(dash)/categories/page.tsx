"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import {
  Badge, Button, Card, Cell, EmptyState, ErrorNote, Field, Input,
  Modal, PageHeader, Row, SkeletonRows, Table, Toggle,
} from "@/components/ui";
import { FilterBar, SearchFilter, SelectFilter } from "@/components/filters";
import { ExportButton } from "@/components/export";

type Category = {
  _id: string;
  name: string;
  icon: string;
  color: string;
  active: boolean;
  sortOrder: number;
  comingSoon: boolean;
  serviceCount?: number;
  liveServiceCount?: number;
};

type Draft = Partial<Category> & { _id?: string };

export default function CategoriesPage() {
  const { data, error, loading, reload } = useApi<Category[]>("/api/admin/categories");

  const [editing, setEditing] = useState<Category | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState("");
  /* Switching a category on or off from the list is asked first — and the
     click no longer falls through to the row, which used to open the editor
     with the value already flipped, so "Cancel" seemed not to undo it. */
  const [confirmToggle, setConfirmToggle] = useState<Category | null>(null);
  const [formError, setFormError] = useState("");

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
        await api("/api/admin/categories", { method: "POST", body: draft });
      } else if (editing) {
        await api(`/api/admin/categories/${editing._id}`, { method: "PUT", body: draft });
      }
      await reload();
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy("");
    }
  }

  async function toggleActive(c: Category) {
    setBusy(c._id);
    try {
      await api(`/api/admin/categories/${c._id}`, { method: "PUT", body: { active: !c.active } });
      await reload();
    } finally {
      setBusy("");
    }
  }

  const allCategories = data ?? [];
  const liveCount = allCategories.filter((c) => c.active).length;

  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const needle = q.toLowerCase();
  const categories = allCategories
    .filter((c) => !needle || [c.name, c.icon].some((v) => String(v || "").toLowerCase().includes(needle)))
    .filter((c) =>
      status === "live" ? c.active && !c.comingSoon
        : status === "soon" ? c.comingSoon
          : status === "off" ? !c.active
            : true,
    );
  const modalOpen = creating || !!editing;

  return (
    <>
      <PageHeader
        title="Categories"
        subtitle="The tiles on the customer home screen. Every service is filed under one of these — pick it on the Services page."
        action={
          <Button
            onClick={() => {
              setCreating(true);
              setDraft({ icon: "grid", color: "forest700", sortOrder: allCategories.length + 1, active: true, comingSoon: false });
            }}
          >
            Add category
          </Button>
        }
      />

      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}

      <FilterBar
        activeCount={[q, status].filter(Boolean).length}
        onReset={() => { setQ(""); setStatus(""); }}
        summary={`${categories.length} of ${allCategories.length}`}
        actions={
          <ExportButton<Category>
            filename="categories"
            rows={categories}
            columns={[
              { label: "Name", value: (r) => r.name },
              { label: "Active", value: (r) => r.active ? "Yes" : "No" },
              { label: "Coming soon", value: (r) => r.comingSoon ? "Yes" : "No" },
              { label: "Services", value: (r) => r.serviceCount ?? "" },
              { label: "Live services", value: (r) => r.liveServiceCount ?? "" },
              { label: "Order", value: (r) => r.sortOrder },
            ]}
          />
        }
      >
        <SearchFilter value={q} onChange={setQ} placeholder="Name or icon…" />
        <SelectFilter
          label="Status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "", label: "Any" },
            { value: "live", label: "Live" },
            { value: "soon", label: "Coming soon" },
            { value: "off", label: "Switched off" },
          ]}
        />
      </FilterBar>

      <Card padded={false}>
        {loading ? (
          <SkeletonRows cols={5} />
        ) : categories.length === 0 ? (
          allCategories.length === 0 ? (
            <EmptyState title="No categories found" body="Add one to get started." />
          ) : (
            <EmptyState title="No categories match" body="Try clearing a filter." />
          )
        ) : (
          <Table head={["Name", "Icon", "Sort Order", "Coming Soon", "Active"]}>
            {categories.map((c) => (
              <Row
                key={c._id}
                onClick={() => setEditing(c)}
              >
                <Cell className={!c.active ? "opacity-60" : ""}>
                  <p className="font-medium text-ink">{c.name}</p>
                  {/* A live tile with nothing behind it opens an empty page in the app. */}
                  {c.active && !c.comingSoon && !c.liveServiceCount ? (
                    <p className="text-xs text-rose-600">No bookable services — add one under Services</p>
                  ) : (
                    <p className="text-xs text-ink-muted">
                      {c.liveServiceCount ?? 0} bookable service{c.liveServiceCount === 1 ? "" : "s"}
                    </p>
                  )}
                </Cell>
                <Cell>
                  <Badge tone="sky">{c.icon}</Badge>
                </Cell>
                <Cell>
                  <p className="font-mono text-[13px] text-ink-muted">{c.sortOrder}</p>
                </Cell>
                <Cell>
                  {c.comingSoon ? <Badge tone="amber">Yes</Badge> : <p className="text-ink-muted">—</p>}
                </Cell>
                <Cell>
                  <div onClick={(e) => e.stopPropagation()}>
                    <Toggle
                      on={c.active}
                      label={c.active ? "Live" : "Off"}
                      onChange={() => setConfirmToggle(c)}
                    />
                  </div>
                </Cell>
              </Row>
            ))}
          </Table>
        )}
      </Card>
      {allCategories.length > 0 && (
        <p className="mt-4 text-[13px] text-ink-muted">{liveCount} live categories</p>
      )}

      <Modal
        open={!!confirmToggle}
        title={confirmToggle?.active ? `Switch off ${confirmToggle?.name}?` : `Switch on ${confirmToggle?.name ?? ""}?`}
        subtitle={
          confirmToggle?.active
            ? "Its services disappear from the app and can't be booked until you switch it back on."
            : "Its services become visible and bookable in the app again."
        }
        onClose={() => setConfirmToggle(null)}
      >
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmToggle(null)}>Cancel</Button>
          <Button
            disabled={!!busy}
            onClick={async () => {
              const c = confirmToggle;
              setConfirmToggle(null);
              if (c) await toggleActive(c);
            }}
          >
            {confirmToggle?.active ? "Switch off" : "Switch on"}
          </Button>
        </div>
      </Modal>

      {/* Editor Modal */}
      <Modal
        open={modalOpen}
        title={creating ? "Add Category" : "Edit Category"}
        onClose={closeForm}
      >
        {formError && <div className="mb-4"><ErrorNote>{formError}</ErrorNote></div>}

        <div className="space-y-5">
          <Field label="Category Name">
            <Input
              autoFocus
              value={draft.name || ""}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="e.g. Plumbing"
            />
          </Field>

          <div className="flex gap-4">
            <div className="flex-1">
              <Field label="Icon Name" hint="Ionicon name (e.g. home, build, bulb)">
                <Input
                  value={draft.icon || ""}
                  onChange={(e) => setDraft({ ...draft, icon: e.target.value })}
                  placeholder="e.g. home"
                />
              </Field>
            </div>
            <div className="flex-1">
              <Field label="Color Theme" hint="e.g. forest700, ember">
                <Input
                  value={draft.color || ""}
                  onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                  placeholder="e.g. forest700"
                />
              </Field>
            </div>
          </div>

          <div className="flex gap-4">
            <div className="flex-1">
              <Field label="Sort Order">
                <Input
                  type="number"
                  value={draft.sortOrder ?? 0}
                  onChange={(e) => setDraft({ ...draft, sortOrder: parseInt(e.target.value, 10) || 0 })}
                />
              </Field>
            </div>
            <div className="flex-1">
              <Field label="Coming Soon" hint="Shows an alert instead of navigating">
                <Toggle
                  on={Boolean(draft.comingSoon)}
                  label={draft.comingSoon ? "Yes" : "No"}
                  onChange={(next) => setDraft({ ...draft, comingSoon: next })}
                />
              </Field>
            </div>
          </div>

          <div className="flex justify-between pt-2">
            <Button variant="ghost" onClick={closeForm}>Cancel</Button>
            <Button onClick={save} disabled={busy === "save" || !draft.name}>
              {busy === "save" ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
