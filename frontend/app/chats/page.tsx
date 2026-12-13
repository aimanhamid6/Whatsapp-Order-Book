"use client";
/* eslint-disable react-hooks/set-state-in-effect */

import Link from "next/link";
import { ChangeEvent, DragEvent, FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { ConfirmDialog, ErrorNotice, InlineNotice, LoadingState, PageHeading, StatusBadge } from "../components/ui";
import { Icon } from "../components/icons";
import { ChatImport, ExtractionResponse, getImport, getImports, processImport as requestExtraction, uploadImport, deleteImport } from "../lib/api";
import { useBusiness } from "../lib/business-context";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

function formatBytes(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ChatsPage() {
  const { businessId, business, loading: businessLoading } = useBusiness();
  const [imports, setImports] = useState<ChatImport[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<ChatImport | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [extraction, setExtraction] = useState<ExtractionResponse | null>(null);
  const [confirmation, setConfirmation] = useState<"process" | "delete" | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const refreshImports = useCallback(async (preferredId?: string) => {
    if (!businessId) { setLoading(false); return; }
    setLoading(true);
    setError("");
    try {
      const rows = await getImports(businessId);
      setImports(rows);
      const queryId = new URLSearchParams(window.location.search).get("import_id");
      const nextId = [preferredId, queryId, selectedId, rows[0]?.import_id].find((id) => Boolean(id && rows.some((row) => row.import_id === id))) ?? "";
      setSelectedId(nextId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load saved chats.");
    } finally {
      setLoading(false);
    }
  }, [businessId, selectedId]);

  useEffect(() => { void refreshImports(); }, [refreshImports]);

  useEffect(() => {
    if (!businessId || !selectedId) { setDetail(null); return; }
    let active = true;
    setDetail(null);
    setExtraction(null);
    getImport(selectedId, businessId).then((result) => { if (active) setDetail(result); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Could not open this import."); });
    return () => { active = false; };
  }, [businessId, selectedId]);

  function chooseFile(nextFile: File | undefined) {
    setError(""); setNotice("");
    if (!nextFile) return;
    if (!nextFile.name.toLowerCase().endsWith(".txt")) { setFile(null); setError("Choose a WhatsApp export saved as a .txt file."); return; }
    if (nextFile.size > MAX_FILE_BYTES) { setFile(null); setError("This file is larger than the 10 MB upload limit."); return; }
    setFile(nextFile);
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) { chooseFile(event.target.files?.[0]); }
  function onDrop(event: DragEvent<HTMLDivElement>) { event.preventDefault(); setDragging(false); chooseFile(event.dataTransfer.files?.[0]); }

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setNotice(""); setExtraction(null);
    if (!file || !businessId) { setError("Choose a TXT export and make sure a business is selected."); return; }
    setUploading(true);
    try {
      const result = await uploadImport(file, businessId);
      setSelectedId(result.import_id);
      setDetail(result);
      setNotice(result.duplicate ? "This export was already saved for this business. The existing import is open." : "Chat imported and parsed. Review the message preview before extracting orders.");
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      await refreshImports(result.import_id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The chat could not be imported.");
    } finally { setUploading(false); }
  }

  async function handleProcess() {
    if (!detail || !businessId) return;
    setConfirmation(null); setError(""); setNotice(""); setProcessing(true);
    try {
      const result = await requestExtraction(detail.import_id, businessId);
      setExtraction(result);
      setNotice(result.orders.length ? `${result.orders.length} draft order${result.orders.length === 1 ? "" : "s"} ready to review.` : "No clear order was found in the latest messages.");
      await refreshImports(detail.import_id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Order extraction could not finish.");
    } finally { setProcessing(false); }
  }

  async function handleDelete() {
    if (!detail || !businessId) return;
    setConfirmation(null); setError(""); setNotice(""); setDeleting(true);
    const deletedId = detail.import_id;
    try {
      await deleteImport(deletedId, businessId);
      setImports((current) => current.filter((item) => item.import_id !== deletedId));
      setSelectedId(""); setDetail(null); setExtraction(null);
      setNotice("The saved TXT, parsed messages, and draft suggestions were deleted from this workspace.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The import could not be deleted.");
    } finally { setDeleting(false); }
  }

  const oldestSkipped = extraction?.older_messages_skipped ?? 0;
  if (businessLoading || loading) return <LoadingState label="Loading saved chats" />;

  return (
    <div className="page-stack">
      <PageHeading eyebrow={business?.name ?? "Chat imports"} title="Chats" description="Import a WhatsApp TXT export, inspect its messages, and create draft order suggestions." />
      {error && <ErrorNotice>{error}</ErrorNotice>}
      {notice && <InlineNotice>{notice}</InlineNotice>}

      <div className="chats-layout">
        <section className="chat-workspace-column">
          <section id="upload-chat" className="surface-panel upload-panel">
            <div className="panel-heading"><div><p className="eyebrow">New import</p><h2>Upload a WhatsApp chat</h2></div><span className="file-limit">TXT · up to 10 MB</span></div>
            <form onSubmit={handleUpload}>
              <div className={`dropzone${dragging ? " dropzone--active" : ""}${file ? " dropzone--selected" : ""}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop}>
                <input ref={inputRef} id="chat-file" className="visually-hidden" type="file" accept=".txt,text/plain" onChange={onFileChange} />
                <span className="dropzone__icon"><Icon name={file ? "file" : "upload"} size={22} /></span>
                <div className="dropzone__copy"><strong>{file ? file.name : "Drop a TXT export here"}</strong><span>{file ? `${formatBytes(file.size)} · Ready to import` : "Or browse files from your device"}</span></div>
                <button type="button" className="btn btn--secondary" onClick={() => inputRef.current?.click()}>Browse files</button>
              </div>
              <p className="form-help">The original TXT and parsed messages are stored privately in this local workspace for up to six months. You can delete an import earlier.</p>
              <button type="submit" className="btn btn--primary" disabled={!file || uploading || !businessId}>{uploading ? "Saving and parsing…" : "Import chat"}<Icon name="arrow" size={16} /></button>
            </form>
          </section>

          <section className="surface-panel saved-chats-panel">
            <div className="panel-heading"><div><p className="eyebrow">Chat library</p><h2>Saved imports <span className="count-badge">{imports.length}</span></h2></div><button type="button" className="icon-button" aria-label="Refresh imports" onClick={() => void refreshImports()}><Icon name="refresh" size={18} /></button></div>
            {error ? null : <ul className="saved-chat-list">{imports.map((item) => <li key={item.import_id} className={`saved-chat-row${selectedId === item.import_id ? " is-selected" : ""}`}>
              <button type="button" className="saved-chat-row__open" onClick={() => { setSelectedId(item.import_id); setExtraction(null); setNotice(""); }} aria-current={selectedId === item.import_id ? "true" : undefined}>
                <span className="saved-chat-row__icon"><Icon name="file" size={18} /></span>
                <span className="saved-chat-row__copy"><strong title={item.filename}>{item.filename}</strong><small>{item.total_messages.toLocaleString()} messages</small></span>
              </button>
              <StatusBadge status={item.status} />
            </li>)}</ul>}
            {!imports.length && !error && <div className="saved-chat-empty"><span className="empty-state__icon"><Icon name="chat" /></span><h3>No chats yet</h3><p>Choose a WhatsApp TXT export to add the first import.</p></div>}
          </section>
        </section>

        <section className="surface-panel chat-detail-panel" aria-live="polite">
          {!detail ? <div className="chat-detail-empty"><span className="empty-state__icon"><Icon name="file" size={22} /></span><h2>Select a saved chat</h2><p>Its parsed messages and available actions will appear here.</p></div> : <>
            <div className="chat-detail-header"><div><p className="eyebrow">Selected import</p><h2 title={detail.filename}>{detail.filename}</h2><p className="chat-detail-meta">{detail.total_messages.toLocaleString()} parsed messages</p></div><StatusBadge status={detail.status} /></div>
            {detail.duplicate && <InlineNotice>This file was already imported for this business.</InlineNotice>}
            {!!detail.warnings?.length && <div className="warning-stack">{detail.warnings.map((warning, index) => <div className="notice notice--warning" key={`${warning}-${index}`}><Icon name="alert" size={18} /><span>{warning}</span></div>)}</div>}
            <div className="chat-action-row">
              <button type="button" className="btn btn--primary" disabled={processing || deleting || !detail.total_messages} onClick={() => setConfirmation("process")}><Icon name="review" size={17} />{processing ? "Extracting orders…" : "Extract orders"}</button>
              <button type="button" className="btn btn--secondary btn--delete" disabled={processing || deleting} onClick={() => setConfirmation("delete")}><Icon name="trash" size={16} />{deleting ? "Deleting…" : "Delete import"}</button>
            </div>
            <div className="section-divider" />
            <div className="panel-heading message-heading"><div><p className="eyebrow">Source messages</p><h3>Preview</h3></div><span className="preview-limit">First {detail.preview?.length ?? 0} of {detail.total_messages}</span></div>
            {detail.preview?.length ? <div className="message-list">{detail.preview.map((message) => <article className="message-card" key={message.line_number}>
              <div className="message-card__meta"><strong>{message.sender || "Unknown sender"}</strong><span>Line {message.line_number}{message.sent_at ? ` · ${new Intl.DateTimeFormat("en-PK", { dateStyle: "short", timeStyle: "short" }).format(new Date(message.sent_at))}` : ""}</span></div>
              <p>{message.body}</p>
            </article>)}</div> : <div className="empty-inline">No preview messages were returned for this import.</div>}
            {extraction && <div className="extraction-result">
              {!!oldestSkipped && <div className="notice notice--warning"><Icon name="alert" size={18} /><span>The oldest {oldestSkipped.toLocaleString()} messages were skipped. Only the latest 100 were considered.</span></div>}
              {extraction.orders.length > 0 && <Link href="/review" className="btn btn--secondary extraction-result__link">Open review queue<Icon name="arrow" size={16} /></Link>}
            </div>}
          </>}
        </section>
      </div>

      <ConfirmDialog
        open={confirmation === "process"}
        title="Send latest messages for extraction?"
        description="The latest 100 messages (up to the prompt size limit) will be sent to your configured AI provider. Re-running replaces this import’s previous draft suggestions. Provider free-tier limits apply."
        confirmLabel={processing ? "Processing…" : "Continue"}
        onCancel={() => setConfirmation(null)}
        onConfirm={() => void handleProcess()}
      />
      <ConfirmDialog
        open={confirmation === "delete"}
        title="Delete this chat import?"
        description="The saved TXT copy, parsed messages, and draft suggestions will be removed from this workspace. The original export in your Downloads folder is not affected."
        confirmLabel={deleting ? "Deleting…" : "Delete import"}
        tone="danger"
        onCancel={() => setConfirmation(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
