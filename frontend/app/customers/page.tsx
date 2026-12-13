"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "../components/icons";
import { ErrorNotice, LoadingState, PageHeading } from "../components/ui";
import { CustomerSummary, createCustomer, getCustomers, updateCustomer } from "../lib/api";
import { useBusiness } from "../lib/business-context";

function money(minor: number, currency: string) {
  try { return new Intl.NumberFormat("en-PK", { style: "currency", currency }).format(minor / 100); }
  catch { return `${(minor / 100).toFixed(2)} ${currency}`; }
}

export default function CustomersPage() {
  const { business, businessId, loading: businessLoading } = useBusiness();
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    if (!businessId) { setLoading(false); return; }
    setLoading(true); setError("");
    try { setCustomers(await getCustomers(businessId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load customers."); }
    finally { setLoading(false); }
  }, [businessId]);
  useEffect(() => { void refresh(); }, [refresh]);

  const visible = useMemo(() => customers.filter((customer) => `${customer.name} ${customer.phone ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())), [customers, query]);

  function openEdit(customer: CustomerSummary) {
    setEditing(customer.id); setFormOpen(true); setName(customer.name); setPhone(customer.phone ?? ""); setNotice(""); setError("");
  }

  function closeForm() { setFormOpen(false); setEditing(null); setName(""); setPhone(""); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!businessId) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const input = { name: name.trim(), phone: phone.trim() || null };
      if (editing) await updateCustomer(businessId, editing, input);
      else await createCustomer(businessId, input);
      closeForm(); setNotice(editing ? "Customer updated." : "Customer added."); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save customer."); }
    finally { setSaving(false); }
  }

  if (businessLoading || loading) return <LoadingState label="Loading customers" />;
  return <div className="page-stack">
    <PageHeading eyebrow={business?.name ?? "Customer directory"} title="Customers" description="Customer records are business-scoped. Similar names are kept separate until you choose to combine them." action={<button className="btn btn--primary" type="button" onClick={() => { closeForm(); setFormOpen(true); }}><Icon name="customers" size={16} />Add customer</button>} />
    {error && <ErrorNotice onRetry={() => void refresh()}>{error}</ErrorNotice>}
    {notice && <div className="notice notice--success" role="status">{notice}</div>}
    {formOpen && <section className="surface-panel customer-form-panel"><div className="panel-heading"><div><p className="eyebrow">{editing ? "Edit record" : "New record"}</p><h2>{editing ? "Update customer" : "Add a customer"}</h2></div><button className="icon-button" type="button" aria-label="Close customer form" onClick={closeForm}><Icon name="close" size={17} /></button></div><form className="customer-form" onSubmit={(event) => void submit(event)}><label>Name<input required maxLength={255} value={name} onChange={(event) => setName(event.target.value)} /></label><label>Phone (optional)<input maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} /></label><div className="customer-form__actions"><button type="button" className="btn btn--secondary" onClick={closeForm}>Cancel</button><button type="submit" className="btn btn--primary" disabled={saving}>{saving ? "Saving…" : "Save customer"}</button></div></form></section>}
    <section className="surface-panel customer-panel">
      <div className="orders-toolbar"><div><p className="eyebrow">Directory</p><h2>{visible.length} customer{visible.length === 1 ? "" : "s"}</h2></div><label className="orders-search"><Icon name="customers" size={16} /><input aria-label="Search customers" placeholder="Search name or phone" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
      {!visible.length ? <div className="empty-state"><span className="empty-state__icon"><Icon name="customers" /></span><h3>{customers.length ? "No matching customers" : "No customers yet"}</h3><p>{customers.length ? "Try another name or phone number." : "Customers appear here when you add one or confirm an order with customer details."}</p></div> : <div className="customer-list">{visible.map((customer) => <article className="customer-row" key={customer.id}>
        <div className="customer-row__identity"><span className="customer-avatar"><Icon name="customers" size={18} /></span><span><strong>{customer.name}</strong><small>{customer.phone || "Phone not provided"}</small></span></div>
        <div className="customer-row__orders"><strong>{customer.order_count}</strong><small>orders</small></div>
        <div className="customer-row__totals">{customer.totals_by_currency.length ? customer.totals_by_currency.map((total) => <span key={total.currency}><small>{total.currency} · spent</small><strong>{money(total.total_spend_minor, total.currency)}</strong><small>Due {money(total.balance_due_minor, total.currency)}</small></span>) : <small>No confirmed orders linked</small>}</div>
        <button className="icon-button" type="button" aria-label={`Edit ${customer.name}`} onClick={() => openEdit(customer)}><Icon name="external" size={16} /></button>
      </article>)}</div>}
    </section>
  </div>;
}
