"use client";

import { FormEvent, useEffect, useState } from "react";
import { PageHeading, ErrorNotice, LoadingState } from "../components/ui";
import { AssistantReply, askBusinessAssistant } from "../lib/api";
import { useBusiness } from "../lib/business-context";

type ConversationTurn = { question: string; reply: AssistantReply };

export default function AssistantPage() {
  const { business, businessId, loading: businessLoading } = useBusiness();
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [threadId, setThreadId] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!businessId) return;
    setTurns([]);
    const storageKey = `assistant-thread-${businessId}`;
    const existing = localStorage.getItem(storageKey);
    const next = existing || crypto.randomUUID();
    if (!existing) localStorage.setItem(storageKey, next);
    setThreadId(next);
  }, [businessId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!businessId || !question.trim()) return;
    setPending(true);
    setError("");
    const submittedQuestion = question.trim();
    const storageKey = `assistant-thread-${businessId}`;
    const activeThread = threadId || localStorage.getItem(storageKey) || crypto.randomUUID();
    if (!threadId) {
      localStorage.setItem(storageKey, activeThread);
      setThreadId(activeThread);
    }
    try {
      const reply = await askBusinessAssistant(businessId, submittedQuestion, activeThread);
      setTurns((current) => [...current, { question: submittedQuestion, reply }]);
      setQuestion("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not get an answer.");
    } finally {
      setPending(false);
    }
  }

  if (businessLoading) return <LoadingState label="Loading assistant" />;
  return <div className="page-stack">
    <PageHeading
      eyebrow={business?.name ?? "Business assistant"}
      title="Ask your order book"
      description="The Supervisor routes your question to an order lookup or business insights agent. Try “Show recent orders” or “How much is still due?”"
    />
    {error && <ErrorNotice>{error}</ErrorNotice>}
    <section className="surface-panel assistant-panel">
      <div className="assistant-intro"><p className="eyebrow">LangGraph multi-agent assistant</p><h2>What would you like to know?</h2><p>Questions are answered from this business’s confirmed records.</p></div>
      <form className="assistant-form" onSubmit={(event) => void submit(event)}>
        <label htmlFor="assistant-question">Your question</label>
        <textarea id="assistant-question" rows={3} maxLength={1000} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about orders, payments, sales, or balances…" />
        <div className="assistant-form-footer">
          {pending && <span className="assistant-routing" role="status">Supervisor is routing your question…</span>}
          <button type="submit" className="btn btn--primary" disabled={pending || !question.trim() || !businessId}>{pending ? "Working…" : "Ask assistant"}</button>
        </div>
      </form>
      {turns.length > 0 && <div className="assistant-conversation" aria-live="polite">
        {turns.map((turn, index) => <article className="assistant-turn" key={`${turn.reply.thread_id}-${index}`}>
          <div className="assistant-user-question"><span>You</span><p>{turn.question}</p></div>
          <div className="assistant-agent-answer">
            <div className="assistant-agent-header"><strong>{turn.reply.agent_label}</strong><span>Routed by Supervisor</span></div>
            <p>{turn.reply.answer}</p>
            <small>{turn.reply.routing_reason} · Tool: {turn.reply.agent === "business_insights" ? "get_business_metrics" : "search_confirmed_orders"}</small>
            {turn.reply.evidence.length > 0 && <details className="assistant-evidence"><summary>View supporting records ({turn.reply.evidence.length})</summary>
              {turn.reply.evidence.map((item) => <span key={item.order_id}>{item.customer || "Customer not identified"} · {item.currency} · {item.order_id.slice(0, 8)}</span>)}
            </details>}
          </div>
        </article>)}
      </div>}
    </section>
  </div>;
}
