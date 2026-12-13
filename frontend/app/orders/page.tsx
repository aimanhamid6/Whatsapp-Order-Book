"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ErrorNotice, LoadingState, PageHeading, StatusBadge } from "../components/ui";
import { Icon } from "../components/icons";
import { ConfirmedOrder, getOrders, recordOrderPayment, refundOrderPayment } from "../lib/api";
import { useBusiness } from "../lib/business-context";

function amount(value: number | null, currency: string) {
  if (value === null) return "Not provided";
  try { return new Intl.NumberFormat("en-PK", { style: "currency", currency }).format(value / 100); }
  catch { return `${(value / 100).toFixed(2)} ${currency}`; }
}

export default function OrdersPage() {
  const { businessId, business, loading: businessLoading } = useBusiness();
  const [orders, setOrders] = useState<ConfirmedOrder[]>([]);
  const [query, setQuery] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [paymentValues, setPaymentValues] = useState<Record<string, { amount: string; method: string }>>({});
  const [refundValues, setRefundValues] = useState<Record<string, { amount: string; reason: string }>>({});
  const [savingOrderId, setSavingOrderId] = useState("");
  const refresh = useCallback(async () => {
    if (!businessId) { setLoading(false); return; }
    setLoading(true); setError("");
    try { setOrders(await getOrders(businessId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load confirmed orders."); }
    finally { setLoading(false); }
  }, [businessId]);
  useEffect(() => { void refresh(); }, [refresh]);

  const visibleOrders = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesQuery = !normalized || [order.customer_name, order.items.map((item) => item.product_name).join(" "), order.status].join(" ").toLowerCase().includes(normalized);
      return matchesQuery && (paymentFilter === "all" || order.payment_status === paymentFilter);
    });
  }, [orders, query, paymentFilter]);

  async function submitPayment(event: React.FormEvent<HTMLFormElement>, order: ConfirmedOrder) {
    event.preventDefault();
    if (!businessId) return;
    const value = paymentValues[order.id];
    const amountMinor = Math.round(Number(value?.amount) * 100);
    if (!Number.isFinite(amountMinor) || amountMinor <= 0 || !value?.method.trim()) return;
    setSavingOrderId(order.id); setError("");
    try {
      await recordOrderPayment(order.id, businessId, { amount_minor: amountMinor, method: value.method.trim() });
      setPaymentValues((current) => ({ ...current, [order.id]: { amount: "", method: "" } }));
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not record payment."); }
    finally { setSavingOrderId(""); }
  }

  async function submitRefund(event: React.FormEvent<HTMLFormElement>, order: ConfirmedOrder, paymentId: string) {
    event.preventDefault();
    if (!businessId) return;
    const value = refundValues[paymentId];
    const amountMinor = Math.round(Number(value?.amount) * 100);
    if (!Number.isFinite(amountMinor) || amountMinor <= 0) return;
    setSavingOrderId(order.id); setError("");
    try {
      await refundOrderPayment(order.id, paymentId, businessId, { amount_minor: amountMinor, reason: value?.reason.trim() || null });
      setRefundValues((current) => ({ ...current, [paymentId]: { amount: "", reason: "" } }));
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not record refund."); }
    finally { setSavingOrderId(""); }
  }

  if (businessLoading || loading) return <LoadingState label="Loading confirmed orders" />;
  return <div className="page-stack">
    <PageHeading eyebrow={business?.name ?? "Order book"} title="Orders" description="Orders confirmed from reviewed AI drafts." action={<Link href="/chats" className="btn btn--secondary"><Icon name="upload" size={16} />Import chat</Link>} />
    {error && <ErrorNotice onRetry={() => void refresh()}>{error}</ErrorNotice>}
    {!error && <section className="surface-panel orders-panel">
      <div className="orders-toolbar"><div><p className="eyebrow">Confirmed records</p><h2>{visibleOrders.length} order{visibleOrders.length === 1 ? "" : "s"}</h2></div><div className="orders-filters"><label className="orders-search"><Icon name="chat" size={16} /><input aria-label="Search orders" placeholder="Search customer or item" value={query} onChange={(event) => setQuery(event.target.value)} /></label><label className="orders-status-filter"><span>Payment</span><select aria-label="Filter by payment status" value={paymentFilter} onChange={(event) => setPaymentFilter(event.target.value)}><option value="all">All statuses</option><option value="unpaid">Unpaid</option><option value="partially_paid">Partially paid</option><option value="paid">Paid</option><option value="unknown">Total not provided</option></select></label></div></div>
      {!visibleOrders.length ? <div className="empty-state"><span className="empty-state__icon"><Icon name="file" /></span><h3>{orders.length ? "No matching orders" : "No confirmed orders yet"}</h3><p>{orders.length ? "Try another customer or item name." : "Review an AI suggestion and confirm it to add the first order."}</p>{!orders.length && <Link href="/review" className="btn btn--secondary">Open review<Icon name="arrow" size={15} /></Link>}</div> : <div className="orders-list">{visibleOrders.map((order) => <article className="order-row" key={order.id}>
        <div className="order-row__customer"><span className="import-row__icon"><Icon name="file" size={18} /></span><span><strong>{order.customer_name || "Customer not identified"}</strong><small>{order.ordered_at ? new Date(order.ordered_at).toLocaleDateString("en-PK") : `Confirmed ${new Date(order.created_at).toLocaleDateString("en-PK")}`}</small></span></div>
        <div className="order-row__items">{order.items.map((item, index) => <span key={`${item.product_name}-${index}`}>{item.quantity ? `${item.quantity} × ` : ""}{item.product_name}</span>)}</div>
        <div className="order-row__total"><small>Order total</small><strong>{amount(order.stated_total_minor, order.currency)}</strong><small>Paid: {amount(order.paid_minor, order.currency)}</small>{order.refunded_minor > 0 && <small>Refunded: {amount(order.refunded_minor, order.currency)}</small>}<small>Due: {amount(order.balance_due_minor, order.currency)}</small></div>
        <div className="order-row__statuses"><StatusBadge status={order.payment_status} /><details className="payment-entry">
          <summary>{order.balance_due_minor === 0 ? "Paid in full" : "Record payment"}</summary>
          {order.balance_due_minor !== null && order.balance_due_minor > 0 && <form onSubmit={(event) => void submitPayment(event, order)}>
            <label>Amount ({order.currency})<input type="number" min="0.01" step="0.01" max={order.balance_due_minor / 100} required value={paymentValues[order.id]?.amount ?? ""} onChange={(event) => setPaymentValues((current) => ({ ...current, [order.id]: { amount: event.target.value, method: current[order.id]?.method ?? "" } }))} /></label>
            <label>Method<input placeholder="Cash, bank transfer…" required value={paymentValues[order.id]?.method ?? ""} onChange={(event) => setPaymentValues((current) => ({ ...current, [order.id]: { amount: current[order.id]?.amount ?? "", method: event.target.value } }))} /></label>
            <button type="submit" className="btn btn--secondary btn--sm" disabled={savingOrderId === order.id}>{savingOrderId === order.id ? "Saving…" : "Save payment"}</button>
          </form>}
        </details></div>
        {order.payments.length > 0 && <details className="refund-entry"><summary>Payments and refunds ({order.payments.length})</summary><div className="refund-entry__list">{order.payments.map((payment) => {
          const refundableMinor = payment.amount_minor - payment.refunded_minor;
          return <div className="refund-entry__payment" key={payment.id}><div><strong>{amount(payment.amount_minor, order.currency)} · {payment.method}</strong><small>Received {new Date(payment.received_at).toLocaleDateString("en-PK")} · Refunded {amount(payment.refunded_minor, order.currency)}</small></div>
            {refundableMinor > 0 && <form onSubmit={(event) => void submitRefund(event, order, payment.id)}>
              <label>Refund ({order.currency})<input type="number" min="0.01" step="0.01" max={refundableMinor / 100} required value={refundValues[payment.id]?.amount ?? ""} onChange={(event) => setRefundValues((current) => ({ ...current, [payment.id]: { amount: event.target.value, reason: current[payment.id]?.reason ?? "" } }))} /></label>
              <label>Reason (optional)<input maxLength={500} value={refundValues[payment.id]?.reason ?? ""} onChange={(event) => setRefundValues((current) => ({ ...current, [payment.id]: { amount: current[payment.id]?.amount ?? "", reason: event.target.value } }))} /></label>
              <button type="submit" className="btn btn--secondary btn--sm" disabled={savingOrderId === order.id}>{savingOrderId === order.id ? "Saving…" : "Record refund"}</button>
            </form>}
          </div>;
        })}</div></details>}
        <StatusBadge status={order.status} />
      </article>)}</div>}
    </section>}
  </div>;
}
