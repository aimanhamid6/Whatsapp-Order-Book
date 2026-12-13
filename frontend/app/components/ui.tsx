"use client";

import { ReactNode, useEffect, useRef } from "react";
import { Icon, IconName } from "./icons";

export function PageHeading({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {action && <div className="page-heading__action">{action}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone = status === "review_ready" || status === "completed" || status === "paid" ? "success" : status === "failed" ? "danger" : status === "processing" || status === "queued" || status === "unpaid" || status === "partially_paid" ? "warning" : "neutral";
  const label = status.replaceAll("_", " ");
  return <span className={`status-badge status-badge--${tone}`}><span className="status-badge__dot" />{label}</span>;
}

export function MetricCard({ label, value, detail, icon }: { label: string; value: number | string; detail: string; icon: IconName }) {
  return (
    <article className="metric-card">
      <div className="metric-card__top"><span>{label}</span><span className="metric-card__icon"><Icon name={icon} size={18} /></span></div>
      <p className="metric-card__value">{value}</p>
      <p className="metric-card__detail">{detail}</p>
    </article>
  );
}

export function EmptyState({ icon, title, detail, action }: { icon: IconName; title: string; detail: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-state__icon"><Icon name={icon} size={22} /></div>
      <h3>{title}</h3>
      <p>{detail}</p>
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  );
}

export function ErrorNotice({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return <div className="notice notice--error" role="alert"><Icon name="alert" size={18} /><span>{children}</span>{onRetry && <button type="button" className="text-button" onClick={onRetry}>Try again</button>}</div>;
}

export function InlineNotice({ children }: { children: ReactNode }) {
  return <div className="notice notice--info" role="status"><Icon name="file" size={18} /><span>{children}</span></div>;
}

export function LoadingState({ label = "Loading workspace data" }: { label?: string }) {
  return <div className="loading-state" role="status"><span className="loading-state__line" />{label}</div>;
}

export function ConfirmDialog({ open, title, description, confirmLabel, tone = "primary", onCancel, onConfirm }: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: "primary" | "danger";
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <section className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-description">
        <div className={`dialog__icon dialog__icon--${tone}`}><Icon name={tone === "danger" ? "trash" : "upload"} /></div>
        <h2 id="confirm-title">{title}</h2>
        <p id="confirm-description">{description}</p>
        <div className="dialog__actions">
          <button ref={cancelRef} type="button" className="btn btn--secondary" onClick={onCancel}>Cancel</button>
          <button type="button" className={`btn ${tone === "danger" ? "btn--danger" : "btn--primary"}`} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </section>
    </div>
  );
}

export function NoticeBar({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "success" | "warning" }) {
  return <div className={`notice notice--${tone}`} role="status">{children}</div>;
}
