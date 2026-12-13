"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Candidate, OrderPayload, approveCandidate, getCandidates, getImports, rejectCandidate, updateCandidate } from "../lib/api";
import { useBusiness } from "../lib/business-context";
import { ConfirmDialog, ErrorNotice, InlineNotice, LoadingState, PageHeading, StatusBadge } from "../components/ui";
import { Icon } from "../components/icons";

type ReviewEntry = { candidate: Candidate; importId: string; filename: string };
type Draft = { id: string; payload: OrderPayload };

function moneyInput(value: number | null) { return value === null ? "" : (value / 100).toFixed(2); }
function minorUnits(value: string) { if (!value.trim()) return null; const parsed = Number(value); return Number.isFinite(parsed) ? Math.round(parsed * 100) : null; }

export default function ReviewPage() {
  const { businessId, business, loading: businessLoading } = useBusiness();
  const [entries, setEntries] = useState<ReviewEntry[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmation, setConfirmation] = useState<"approve" | "reject" | null>(null);

  const refresh = useCallback(async () => {
    if (!businessId) { setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const imports = await getImports(businessId);
      const ready = imports.filter((item) => item.status === "review_ready");
      const groups = await Promise.all(ready.map(async (item) => ({ item, candidates: await getCandidates(item.import_id, businessId) })));
      const pending = groups.flatMap(({ item, candidates }) => candidates.filter((candidate) => candidate.status === "needs_review" && candidate.type === "order").map((candidate) => ({ candidate, importId: item.import_id, filename: item.filename })));
      setEntries(pending);
      setSelectedId((current) => pending.some((entry) => entry.candidate.id === current) ? current : pending[0]?.candidate.id ?? "");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load review candidates."); }
    finally { setLoading(false); }
  }, [businessId]);

  useEffect(() => { void refresh(); }, [refresh]);
  const selected = useMemo(() => entries.find((entry) => entry.candidate.id === selectedId) ?? null, [entries, selectedId]);
  const payload = draft && selected && draft.id === selected.candidate.id ? draft.payload : selected?.candidate.payload ?? null;

  function changePayload(next: OrderPayload) {
    if (selected) setDraft({ id: selected.candidate.id, payload: next });
  }

  async function saveDraft() {
    if (!selected || !payload || !businessId) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await updateCandidate(selected.importId, selected.candidate.id, businessId, payload);
      setDraft(null); setNotice("Draft changes saved."); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save draft changes."); }
    finally { setSaving(false); }
  }

  async function finishReview() {
    if (!selected || !payload || !businessId || !confirmation) return;
    const action = confirmation; setConfirmation(null); setSaving(true); setError(""); setNotice("");
    try {
      if (action === "approve") {
        const result = await approveCandidate(selected.importId, selected.candidate.id, businessId, payload);
        setNotice(result.already_approved ? "This order was already confirmed." : "Order confirmed and saved.");
      } else {
        await rejectCandidate(selected.importId, selected.candidate.id, businessId);
        setNotice("Draft rejected.");
      }
      setDraft(null); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not update this draft."); }
    finally { setSaving(false); }
  }

  if (businessLoading || loading) return <LoadingState label="Loading review candidates" />;

  return (
    <div className="page-stack">
      <PageHeading eyebrow={business?.name ?? "Draft orders"} title="Review orders" description="Check the source messages, correct the suggestion, then confirm or reject it." />
      {error && <ErrorNotice onRetry={() => void refresh()}>{error}</ErrorNotice>}
      {notice && <InlineNotice>{notice} {notice.includes("confirmed") && <Link href="/orders" className="text-link">Open orders<Icon name="arrow" size={15} /></Link>}</InlineNotice>}

      {!entries.length && !error ? <section className="surface-panel review-empty-panel"><div className="empty-state"><div className="empty-state__icon"><Icon name="review" size={22} /></div><h3>No draft orders to review</h3><p>Imports with order suggestions appear here after extraction.</p><Link className="btn btn--secondary" href="/chats">Open chats<Icon name="arrow" size={16} /></Link></div></section> : entries.length > 0 && <div className="review-layout">
        <section className="surface-panel review-queue-panel">
          <div className="panel-heading"><div><p className="eyebrow">Candidate queue</p><h2>Draft suggestions <span className="count-badge">{entries.length}</span></h2></div><button type="button" className="icon-button" aria-label="Refresh review queue" onClick={() => void refresh()}><Icon name="refresh" size={18} /></button></div>
          <ul className="candidate-list">{entries.map(({ candidate, filename }) => <li key={candidate.id}><button type="button" className={`candidate-row${candidate.id === selectedId ? " is-selected" : ""}`} onClick={() => { setSelectedId(candidate.id); setDraft(null); }} aria-current={candidate.id === selectedId ? "true" : undefined}>
            <span className="candidate-row__main"><strong>{candidate.payload.customer_name || "Customer not identified"}</strong><small>{filename} · {candidate.payload.items.length} item{candidate.payload.items.length === 1 ? "" : "s"}</small></span><span className="candidate-row__meta"><StatusBadge status={candidate.status} /><small>{candidate.confidence === null ? "Confidence not provided" : `${Math.round(candidate.confidence * 100)}% confidence`}</small></span>
          </button></li>)}</ul>
        </section>

        {selected && payload && <section className="surface-panel candidate-detail-panel" aria-live="polite">
          <div className="candidate-detail-heading"><div><p className="eyebrow">Order suggestion</p><h2>{payload.customer_name || "Customer not identified"}</h2><p>{selected.filename}</p></div><StatusBadge status={selected.candidate.status} /></div>
          <div className="candidate-confidence"><span>AI confidence</span><strong>{selected.candidate.confidence === null ? "Not provided" : `${Math.round(selected.candidate.confidence * 100)}%`}</strong></div>

          <div className="review-edit-grid">
            <label>Customer name<input value={payload.customer_name ?? ""} onChange={(event) => changePayload({ ...payload, customer_name: event.target.value || null })} /></label>
            <label>Customer phone<input value={payload.customer_phone ?? ""} onChange={(event) => changePayload({ ...payload, customer_phone: event.target.value || null })} /></label>
            <label>Order date<input value={payload.ordered_at ?? ""} placeholder="Not provided" onChange={(event) => changePayload({ ...payload, ordered_at: event.target.value || null })} /></label>
            <label>Stated total ({payload.currency})<input type="number" min="0" step="0.01" value={moneyInput(payload.stated_total_minor)} onChange={(event) => changePayload({ ...payload, stated_total_minor: minorUnits(event.target.value) })} /></label>
            <label>Delivery address<input value={payload.delivery_address ?? ""} onChange={(event) => changePayload({ ...payload, delivery_address: event.target.value || null })} /></label>
          </div>
          <div className="detail-block"><h3>Items</h3><ul className="candidate-items">{payload.items.map((item, index) => <li key={`${item.product_name}-${index}`} className="review-item-edit">
            <label>Product<input value={item.product_name} onChange={(event) => changePayload({ ...payload, items: payload.items.map((current, i) => i === index ? { ...current, product_name: event.target.value } : current) })} /></label>
            <label>Quantity<input value={item.quantity ?? ""} onChange={(event) => changePayload({ ...payload, items: payload.items.map((current, i) => i === index ? { ...current, quantity: event.target.value || null } : current) })} /></label>
            <label>Unit price ({payload.currency})<input type="number" min="0" step="0.01" value={moneyInput(item.unit_price_minor)} onChange={(event) => changePayload({ ...payload, items: payload.items.map((current, i) => i === index ? { ...current, unit_price_minor: minorUnits(event.target.value) } : current) })} /></label>
          </li>)}</ul></div>
          {payload.notes && <div className="candidate-notes"><span>AI note</span><p>{payload.notes}</p></div>}
          <div className="detail-block source-block"><div className="panel-heading"><div><p className="eyebrow">Evidence</p><h3>Source messages</h3></div></div>
            {selected.candidate.sources.length ? <ul className="source-list">{selected.candidate.sources.map((message) => <li key={message.line_number}><span className="source-line-number">Line {message.line_number}</span><div className="source-message"><strong>{message.sender || "Unknown sender"}</strong><p>{message.body}</p></div></li>)}</ul> : <p className="detail-muted">No source messages were cited for this suggestion. Review it carefully before confirming.</p>}
          </div>
          <div className="review-actions"><button type="button" className="btn btn--secondary" disabled={saving || !draft || draft.id !== selected.candidate.id} onClick={() => void saveDraft()}>Save changes</button><button type="button" className="btn btn--secondary btn--delete" disabled={saving} onClick={() => setConfirmation("reject")}>Reject draft</button><button type="button" className="btn btn--primary" disabled={saving || !selected.candidate.sources.length || !payload.items.length || payload.items.some((item) => !item.product_name.trim())} onClick={() => setConfirmation("approve")}><Icon name="check" size={16} />Confirm order</button></div>
        </section>}
      </div>}
      <ConfirmDialog open={confirmation !== null} title={confirmation === "approve" ? "Confirm this order?" : "Reject this draft?"} description={confirmation === "approve" ? "This saves the edited details as a confirmed order in this business. Check the source message and amounts before continuing." : "This removes the suggestion from the review queue. No confirmed order will be created."} confirmLabel={saving ? "Saving…" : confirmation === "approve" ? "Confirm order" : "Reject draft"} tone={confirmation === "reject" ? "danger" : "primary"} onCancel={() => setConfirmation(null)} onConfirm={() => void finishReview()} />
    </div>
  );
}
