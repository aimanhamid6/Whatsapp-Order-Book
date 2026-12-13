"""LangGraph supervisor and read-only business/order specialist agents."""

from __future__ import annotations

import json
import logging
import re
from typing import Annotated, Literal, NotRequired, TypedDict

from langchain_core.messages import AIMessage, AnyMessage, HumanMessage, SystemMessage
from langchain_core.tools import tool
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import create_react_agent
from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from backend.models import Order, OrderPayment, PaymentReversal
from backend.routes.orders import serialize_order
from backend.settings import settings

logger = logging.getLogger(__name__)
_CHECKPOINTER = MemorySaver()


class AssistantState(TypedDict):
    messages: Annotated[list[AnyMessage], add_messages]
    route: NotRequired[Literal["order_lookup", "business_insights"]]
    routing_reason: NotRequired[str]
    agent_label: NotRequired[str]
    answer: NotRequired[str]
    evidence: NotRequired[list[dict]]


class RouteDecision(BaseModel):
    agent: Literal["order_lookup", "business_insights"]
    reason: str = Field(max_length=180)


def _chat_model() -> ChatOpenAI | None:
    if settings.openrouter_api_key:
        return ChatOpenAI(
            model=settings.openrouter_model,
            api_key=settings.openrouter_api_key,
            base_url="https://openrouter.ai/api/v1",
            temperature=0,
            timeout=20,
            max_retries=0,
            default_headers={"HTTP-Referer": "https://vercel.com", "X-Title": "WhatsApp Order Book"},
        )
    if settings.groq_api_key:
        return ChatOpenAI(
            model=settings.groq_model,
            api_key=settings.groq_api_key,
            base_url="https://api.groq.com/openai/v1",
            temperature=0,
            timeout=20,
            max_retries=0,
        )
    return None


def _current_question(messages: list[AnyMessage]) -> str:
    for message in reversed(messages):
        if isinstance(message, HumanMessage):
            return str(message.content)
    return ""


def _heuristic_route(question: str) -> RouteDecision:
    normalized = question.casefold()
    if re.search(r"\b(due|unpaid|balance|baqi|baki|payment|paid|received|wasool|mila|jama|sales|sale|revenue|total|income)\b", normalized):
        return RouteDecision(agent="business_insights", reason="The question asks for a sales, payment, or balance summary.")
    return RouteDecision(agent="order_lookup", reason="The question asks to find or inspect order records.")


def _load_orders(db: Session, business_id: str) -> list[dict]:
    rows = db.scalars(
        select(Order)
        .where(Order.business_id == business_id, Order.status != "cancelled")
        .options(selectinload(Order.items), selectinload(Order.payments).selectinload(OrderPayment.reversals))
        .order_by(Order.created_at.desc())
        .limit(200)
    ).all()
    return [serialize_order(row) for row in rows]


def _minor(value: int | None, currency: str) -> str:
    return f"{currency} {(value or 0) / 100:,.2f}"


def _order_search(db: Session, business_id: str, search_term: str) -> list[dict]:
    orders = _load_orders(db, business_id)
    tokens = [
        token for token in re.findall(r"[\w-]+", search_term.casefold())
        if token not in {"show", "find", "list", "order", "orders", "recent", "latest", "the", "for", "me", "all", "customer", "please"}
    ]
    if tokens:
        filtered = []
        for order in orders:
            haystack = " ".join([
                order.get("id", ""), order.get("customer_name") or "", order.get("customer_phone") or "",
                *(item.get("product_name", "") for item in order.get("items", [])),
            ]).casefold()
            if any(token in haystack for token in tokens):
                filtered.append(order)
        orders = filtered
    return orders[:5]


def _business_metrics(db: Session, business_id: str, metric: str) -> tuple[dict, list[dict]]:
    orders = _load_orders(db, business_id)
    if metric == "sales":
        rows = [order for order in orders if order.get("stated_total_minor") is not None]
        field, label = "net_sales_minor", "Net sales"
    elif metric == "payments":
        rows = orders
        field, label = "paid_minor", "Net payments received"
    else:
        rows = [order for order in orders if order.get("stated_total_minor") is not None]
        field, label = "balance_due_minor", "Outstanding balances"

    currencies = sorted({order["currency"] for order in rows})
    totals = {
        currency: sum(order.get(field) or 0 for order in rows if order["currency"] == currency)
        for currency in currencies
    }
    evidence = [
        {
            "order_id": order["id"],
            "customer": order.get("customer_name"),
            "currency": order["currency"],
            "total_minor": order.get("stated_total_minor"),
            "paid_minor": order.get("paid_minor"),
            "balance_due_minor": order.get("balance_due_minor"),
        }
        for order in rows[:5]
    ]
    return {"label": label, "count": len(rows), "totals_minor": totals}, evidence


def _format_metrics(result: dict) -> str:
    if not result["count"]:
        return "I could not find confirmed records for that in this business yet."
    totals = ", ".join(_minor(amount, currency) for currency, amount in result["totals_minor"].items())
    return f"{result['label']} across {result['count']} confirmed order(s): {totals}."


def _format_orders(orders: list[dict]) -> str:
    if not orders:
        return "I could not find confirmed orders matching that request in this business."
    details = []
    for order in orders:
        customer = order.get("customer_name") or "Customer not identified"
        total = "total unknown" if order.get("stated_total_minor") is None else _minor(order["stated_total_minor"], order["currency"])
        balance = "balance unknown" if order.get("balance_due_minor") is None else f"balance due {_minor(order['balance_due_minor'], order['currency'])}"
        items = ", ".join(item.get("product_name", "item") for item in order.get("items", [])[:4]) or "items not listed"
        details.append(f"{customer}: {items}; {total}; {balance}.")
    return f"Found {len(orders)} matching confirmed order(s). " + " ".join(details)


def _message_content(value: object) -> str:
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        return "".join(part.get("text", "") for part in value if isinstance(part, dict))
    return str(value or "")


def build_assistant_graph(db: Session, business_id: str):
    """Build a tenant-scoped graph for one request; checkpoints share the saver."""
    model = _chat_model()
    captured: dict[str, object] = {}

    @tool
    def search_confirmed_orders(search_term: str) -> str:
        """Search this business's confirmed orders by customer, phone, item, or order ID."""
        orders = _order_search(db, business_id, search_term)
        evidence = [
            {"order_id": order["id"], "customer": order.get("customer_name"), "currency": order["currency"], "total_minor": order.get("stated_total_minor"), "balance_due_minor": order.get("balance_due_minor")}
            for order in orders
        ]
        captured["evidence"] = evidence
        captured["result"] = orders
        return json.dumps(orders, ensure_ascii=False)

    @tool
    def get_business_metrics(metric: Literal["sales", "payments", "outstanding"]) -> str:
        """Read tenant-scoped confirmed sales, payments, or outstanding balances."""
        result, evidence = _business_metrics(db, business_id, metric)
        captured["evidence"] = evidence
        captured["result"] = result
        return json.dumps(result, ensure_ascii=False)

    def supervisor(state: AssistantState) -> dict:
        question = _current_question(state["messages"])
        decision = None
        if model is not None:
            try:
                decision = model.with_structured_output(RouteDecision).invoke([
                    SystemMessage(content=(
                        "You are the supervisor for a small business WhatsApp order book. "
                        "Route sales, revenue, payments received, unpaid balances, and due questions to business_insights. "
                        "Route customer, product, or specific order searches to order_lookup. "
                        "Return only the requested routing decision."
                    )),
                    HumanMessage(content=question),
                ])
                if isinstance(decision, dict):
                    decision = RouteDecision.model_validate(decision)
            except Exception as exc:
                logger.info("Supervisor model unavailable; using safe intent routing: %s", type(exc).__name__)
                decision = None
        if not isinstance(decision, RouteDecision):
            decision = _heuristic_route(question)
        return {"route": decision.agent, "routing_reason": decision.reason}

    def order_lookup_agent(state: AssistantState) -> dict:
        question = _current_question(state["messages"])
        captured.clear()
        answer = ""
        if model is not None:
            try:
                agent = create_react_agent(
                    model,
                    [search_confirmed_orders],
                    prompt=(
                        "You are the Order Lookup Agent. You may only answer using search_confirmed_orders. "
                        "Call the tool before answering. Never invent or expose information outside its results. "
                        "If a request asks for an unsupported action, explain that this agent only searches confirmed orders."
                    ),
                )
                result = agent.invoke({"messages": state["messages"][-10:]}, {"recursion_limit": 6})
                answer = _message_content(result["messages"][-1].content)
            except Exception as exc:
                logger.info("Order lookup model unavailable; using its read-only tool: %s", type(exc).__name__)
        used_tool = "result" in captured
        if not used_tool:
            search_confirmed_orders.invoke({"search_term": question})
        orders = captured.get("result", [])
        if not used_tool or not answer:
            answer = _format_orders(orders if isinstance(orders, list) else [])
        return {
            "messages": [AIMessage(content=answer)],
            "answer": answer,
            "evidence": captured.get("evidence", []),
            "agent_label": "Order Lookup Agent",
        }

    def business_insights_agent(state: AssistantState) -> dict:
        question = _current_question(state["messages"])
        normalized = question.casefold()
        metric: Literal["sales", "payments", "outstanding"]
        if re.search(r"\b(due|unpaid|balance|baqi|baki)\b", normalized):
            metric = "outstanding"
        elif re.search(r"\b(payment|paid|received|wasool|mila|jama)\b", normalized):
            metric = "payments"
        else:
            metric = "sales"
        captured.clear()
        answer = ""
        if model is not None:
            try:
                agent = create_react_agent(
                    model,
                    [get_business_metrics],
                    prompt=(
                        "You are the Business Insights Agent. Use get_business_metrics before answering. "
                        "Choose sales for sales/revenue, payments for money received, and outstanding for unpaid balances. "
                        "Only report values returned by the tool; do not calculate or invent financial facts."
                    ),
                )
                result = agent.invoke({"messages": state["messages"][-10:]}, {"recursion_limit": 6})
                answer = _message_content(result["messages"][-1].content)
            except Exception as exc:
                logger.info("Business insights model unavailable; using its read-only tool: %s", type(exc).__name__)
        used_tool = "result" in captured
        if not used_tool:
            get_business_metrics.invoke({"metric": metric})
        result = captured.get("result", {})
        if not used_tool or not answer:
            answer = _format_metrics(result if isinstance(result, dict) else {"count": 0, "totals_minor": {}, "label": "Summary"})
        return {
            "messages": [AIMessage(content=answer)],
            "answer": answer,
            "evidence": captured.get("evidence", []),
            "agent_label": "Business Insights Agent",
        }

    builder = StateGraph(AssistantState)
    builder.add_node("supervisor", supervisor)
    builder.add_node("order_lookup_agent", order_lookup_agent)
    builder.add_node("business_insights_agent", business_insights_agent)
    builder.add_edge(START, "supervisor")
    builder.add_conditional_edges(
        "supervisor",
        lambda state: state["route"],
        {"order_lookup": "order_lookup_agent", "business_insights": "business_insights_agent"},
    )
    builder.add_edge("order_lookup_agent", END)
    builder.add_edge("business_insights_agent", END)
    return builder.compile(checkpointer=_CHECKPOINTER)


def ask_with_graph(
    db: Session,
    business_id: str,
    user_id: str,
    question: str,
    thread_id: str,
) -> dict:
    graph = build_assistant_graph(db, business_id)
    scoped_thread_id = f"{user_id}:{business_id}:{thread_id}"
    result = graph.invoke(
        {"messages": [HumanMessage(content=question)]},
        {"configurable": {"thread_id": scoped_thread_id}, "recursion_limit": 12},
    )
    return {
        "answer": result.get("answer", "I could not answer that right now."),
        "evidence": result.get("evidence", []),
        "agent": result.get("route", "order_lookup"),
        "agent_label": result.get("agent_label", "Order Lookup Agent"),
        "routing_reason": result.get("routing_reason", "Routed by the supervisor."),
        "thread_id": thread_id,
    }
