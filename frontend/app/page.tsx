"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ImportList } from "./components/import-list";
import { Icon } from "./components/icons";
import { ErrorNotice, LoadingState, MetricCard, PageHeading } from "./components/ui";
import { ChatImport, ConfirmedOrder, getImports, getOrders } from "./lib/api";
import { useBusiness } from "./lib/business-context";

function orderTotal(orders: ConfirmedOrder[], currency: string, field: "total" | "refund" | "net" | "paid" | "due") {
  const relevant = orders.filter((order) => order.currency === currency && order.status !== "cancelled");
  const minor = relevant.reduce((sum, order) => sum + (field === "total" ? order.stated_total_minor ?? 0 : field === "refund" ? order.refunded_minor : field === "net" ? order.net_sales_minor ?? 0 : field === "paid" ? order.paid_minor : order.balance_due_minor ?? 0), 0);
  try { return new Intl.NumberFormat("en-PK", { style: "currency", currency }).format(minor / 100); }
  catch { return `${(minor / 100).toFixed(2)} ${currency}`; }
}

export default function DashboardPage() {
  const router = useRouter();
  const { business, businessId, loading: businessLoading } = useBusiness();
  const [imports, setImports] = useState<ChatImport[]>([]);
  const [orders, setOrders] = useState<ConfirmedOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!businessId) { setLoading(false); return; }
    setLoading(true);
    setError("");
    try {
      const [nextImports, orders] = await Promise.all([getImports(businessId), getOrders(businessId)]);
      setImports(nextImports);
      setOrders(orders);
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load chat imports."); }
    finally { setLoading(false); }
  }, [businessId]);

  useEffect(() => { void refresh(); }, [refresh]);

  const stats = useMemo(() => ({
    chats: imports.length,
    messages: imports.reduce((total, item) => total + item.total_messages, 0),
    review: imports.filter((item) => item.status === "review_ready").length,
    failed: imports.filter((item) => item.status === "failed").length,
    orders: orders.length,
  }), [imports, orders]);

  if (businessLoading || loading) return <LoadingState label="Loading business dashboard" />;

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow={business ? `${business.name} · ${business.currency}` : "Business overview"}
        title="Dashboard"
        description="A clear view of imported chats and drafts waiting for review."
        action={<Link href="/chats" className="btn btn--primary"><Icon name="upload" size={17} />Import WhatsApp chat</Link>}
      />

      {error && <ErrorNotice onRetry={() => void refresh()}>{error}</ErrorNotice>}

      <section className="metric-grid" aria-label="Chat workspace summary">
        <MetricCard label="Imported chats" value={stats.chats} detail="Saved in this business" icon="chat" />
        <MetricCard label="Parsed messages" value={stats.messages.toLocaleString()} detail="Across saved imports" icon="file" />
        <MetricCard label="Chats ready for review" value={stats.review} detail="Imports with draft candidates" icon="review" />
        <MetricCard label="Confirmed orders" value={stats.orders} detail="Saved from reviewed drafts" icon="review" />
      </section>

      <section className="financial-grid" aria-label="Confirmed order and payment summary">
        <MetricCard label="Gross order totals" value={orderTotal(orders, business?.currency ?? "PKR", "total")} detail="Confirmed orders in business currency" icon="review" />
        <MetricCard label="Refunds recorded" value={orderTotal(orders, business?.currency ?? "PKR", "refund")} detail="Linked to original order payments" icon="refresh" />
        <MetricCard label="Net sales" value={orderTotal(orders, business?.currency ?? "PKR", "net")} detail="Gross totals less linked refunds" icon="check" />
        <MetricCard label="Payments received" value={orderTotal(orders, business?.currency ?? "PKR", "paid")} detail="Receipts less recorded reversals" icon="file" />
        <MetricCard label="Balance due" value={orderTotal(orders, business?.currency ?? "PKR", "due")} detail="Remaining on priced orders" icon="clock" />
      </section>

      <div className="dashboard-grid">
        <section className="surface-panel dashboard-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">Workspace activity</p><h2>Recent imports</h2></div>
            <Link href="/chats" className="text-link">View chats<Icon name="arrow" size={16} /></Link>
          </div>
          {loading ? <LoadingState label="Refreshing imports" /> : <ImportList imports={imports.slice(0, 5)} onOpen={(item) => router.push(`/chats?import_id=${encodeURIComponent(item.import_id)}`)} />}
        </section>

        <aside className="surface-panel workflow-panel" aria-labelledby="workflow-title">
          <div className="workflow-panel__top"><span className="workflow-panel__icon"><Icon name="review" size={20} /></span><span className="workflow-panel__label">Current workflow</span></div>
          <h2 id="workflow-title">From chat to a reviewable order</h2>
          <ol className="workflow-steps">
            <li><span className="workflow-step__number">01</span><span><strong>Import a chat</strong><small>Choose a WhatsApp TXT export.</small></span></li>
            <li><span className="workflow-step__number">02</span><span><strong>Check the messages</strong><small>Confirm the export was parsed.</small></span></li>
            <li><span className="workflow-step__number">03</span><span><strong>Review AI drafts</strong><small>Suggestions stay unconfirmed.</small></span></li>
          </ol>
          {stats.review > 0 && <Link href="/review" className="btn btn--secondary workflow-panel__action">Review {stats.review} {stats.review === 1 ? "chat" : "chats"}<Icon name="arrow" size={16} /></Link>}
        </aside>
      </div>

      {stats.failed > 0 && <section className="attention-strip"><span className="attention-strip__icon"><Icon name="alert" size={19} /></span><span><strong>{stats.failed} import{stats.failed === 1 ? "" : "s"} need attention</strong><small>Open the Chats page to inspect or retry an import.</small></span><Link href="/chats" className="text-link">Open chats<Icon name="arrow" size={16} /></Link></section>}
      {imports.length > 0 && <div className="dashboard-footnote"><span className="privacy-dot" />Figures reflect saved imports and parsed messages in the selected business.</div>}
      {imports.length === 0 && !loading && !error && <div className="welcome-note"><Icon name="clock" size={18} /><span>Once you import a chat, its actual message count and processing status will appear here.</span></div>}
    </div>
  );
}
