"use client";

import { FormEvent, useState } from "react";
import { PageHeading, ErrorNotice, LoadingState } from "../components/ui";
import { askBusinessAssistant } from "../lib/api";
import { useBusiness } from "../lib/business-context";

type Answer = Awaited<ReturnType<typeof askBusinessAssistant>>;

export default function AssistantPage() {
  const { business, businessId, loading: businessLoading } = useBusiness();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!businessId || !question.trim()) return;
    setPending(true); setError("");
    try { setAnswer(await askBusinessAssistant(businessId, question.trim())); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not get an answer."); }
    finally { setPending(false); }
  }

  if (businessLoading) return <LoadingState label="Loading assistant" />;
  return <div className="page-stack">
    <PageHeading eyebrow={business?.name ?? "Business assistant"} title="Ask your order book" description="Answers use this business’s confirmed order and payment records." />
    {error && <ErrorNotice>{error}</ErrorNotice>}
    <section className="surface-panel assistant-panel">
      <div className="assistant-intro"><p className="eyebrow">Verified business data</p><h2>What would you like to know?</h2><p>Try “How much is still due?” or “Show net sales.”</p></div>
      <form className="assistant-form" onSubmit={(event) => void submit(event)}>
        <label htmlFor="assistant-question">Your question</label>
        <textarea id="assistant-question" rows={3} maxLength={1000} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about orders, payments, sales, or balances…" />
        <button type="submit" className="btn btn--primary" disabled={pending || !question.trim()}>{pending ? "Checking records…" : "Ask assistant"}</button>
      </form>
      {answer && <div className="assistant-answer" aria-live="polite"><p className="eyebrow">Answer from your records</p><p>{answer.answer}</p>{answer.evidence.length > 0 && <div className="assistant-evidence"><strong>Supporting orders</strong>{answer.evidence.map((item) => <span key={item.order_id}>{item.customer || "Customer not identified"} · {item.currency} · {item.order_id.slice(0, 8)}</span>)}</div>}</div>}
    </section>
  </div>;
}
