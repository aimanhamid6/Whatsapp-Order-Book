export type Business = {
  id: string;
  name: string;
  currency: string;
  timezone: string;
};

export type AccountUser = { id: string; email: string };
export type AuthSession = { access_token: string; token_type: "bearer"; user: AccountUser };
export type CustomerSummary = {
  id: string;
  business_id: string;
  name: string;
  phone: string | null;
  order_count: number;
  totals_by_currency: { currency: string; total_spend_minor: number; paid_minor: number; balance_due_minor: number }[];
  created_at: string;
};

export type ChatMessage = {
  line_number: number;
  sent_at: string | null;
  sender: string | null;
  body: string;
};

export type ChatImport = {
  import_id: string;
  business_id?: string;
  filename: string;
  status: string;
  duplicate?: boolean;
  total_messages: number;
  uploaded_at?: string;
  warnings?: string[];
  preview?: ChatMessage[];
};

export type CandidateItem = {
  product_name: string;
  quantity: string | null;
  unit: string | null;
  unit_price_minor: number | null;
  line_total_minor?: number | null;
  notes: string | null;
};

export type OrderPayload = {
  customer_name: string | null;
  customer_phone: string | null;
  ordered_at: string | null;
  currency: string;
  items: CandidateItem[];
  stated_total_minor: number | null;
  delivery_address: string | null;
  notes: string | null;
};

export type Candidate = {
  id: string;
  type: string;
  status: string;
  confidence: number | null;
  payload: OrderPayload;
  source_lines: number[];
  sources: ChatMessage[];
  created_at: string;
};

export type ConfirmedOrder = {
  id: string;
  business_id: string;
  source_candidate_id: string | null;
  customer_id: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  ordered_at: string | null;
  currency: string;
  stated_total_minor: number | null;
  delivery_address: string | null;
  notes: string | null;
  status: string;
  paid_minor: number;
  refunded_minor: number;
  net_sales_minor: number | null;
  balance_due_minor: number | null;
  payment_status: "unpaid" | "partially_paid" | "paid" | "unknown";
  created_at: string;
  items: CandidateItem[];
  payments: { id: string; amount_minor: number; method: string; received_at: string; notes: string | null; refunded_minor: number; reversals: { id: string; amount_minor: number; reason: string | null; created_at: string }[] }[];
};

export type ExtractionResponse = {
  provider: string | null;
  model: string | null;
  already_processed: boolean;
  orders: Candidate[];
  messages_considered?: number;
  older_messages_skipped?: number;
};

const API_BASE = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  const token = typeof window !== "undefined" ? window.localStorage.getItem("whatsapp-order-book-token") : null;
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let response: Response;
  try {
    response = await fetch(`${API_BASE}/api/v1${path}`, {
      ...options,
      headers,
      cache: "no-store",
    });
  } catch {
    throw new Error("Can't reach the app API. Check that the frontend server is running, then try again.");
  }

  if (response.status === 204) return undefined as T;
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && typeof window !== "undefined" && !path.startsWith("/auth/")) {
      window.dispatchEvent(new Event("whatsapp-order-book-auth-expired"));
    }
    const detail = result && typeof result.detail === "string" ? result.detail : `Request failed (${response.status}).`;
    throw new Error(detail);
  }
  return result as T;
}

export function registerAccount(input: { email: string; password: string; business_name: string }) {
  return request<AuthSession>("/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
}

export function loginAccount(input: { email: string; password: string }) {
  return request<AuthSession>("/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
}

export function getCurrentUser() {
  return request<AccountUser>("/auth/me");
}

export function logoutAccount() {
  return request<{ ok: boolean }>("/auth/logout", { method: "POST" });
}

function businessHeaders(businessId: string): HeadersInit {
  return { "X-Business-Id": businessId };
}

export function getBusinesses() {
  return request<Business[]>("/businesses");
}

export function getImports(businessId: string) {
  return request<ChatImport[]>("/chat-imports", { headers: businessHeaders(businessId) });
}

export function getImport(importId: string, businessId: string) {
  return request<ChatImport>(`/chat-imports/${encodeURIComponent(importId)}`, { headers: businessHeaders(businessId) });
}

export function uploadImport(file: File, businessId: string) {
  const form = new FormData();
  form.append("file", file);
  return request<ChatImport>("/chat-imports", { method: "POST", headers: businessHeaders(businessId), body: form });
}

export function processImport(importId: string, businessId: string) {
  return request<ExtractionResponse>(`/chat-imports/${encodeURIComponent(importId)}/process?force=true`, {
    method: "POST",
    headers: businessHeaders(businessId),
  });
}

export function deleteImport(importId: string, businessId: string) {
  return request<void>(`/chat-imports/${encodeURIComponent(importId)}`, {
    method: "DELETE",
    headers: businessHeaders(businessId),
  });
}

export function getCandidates(importId: string, businessId: string) {
  return request<Candidate[]>(`/chat-imports/${encodeURIComponent(importId)}/candidates`, {
    headers: businessHeaders(businessId),
  });
}

export function updateCandidate(importId: string, candidateId: string, businessId: string, payload: OrderPayload) {
  return request<Candidate>(`/chat-imports/${encodeURIComponent(importId)}/candidates/${encodeURIComponent(candidateId)}`, {
    method: "PATCH",
    headers: { ...businessHeaders(businessId), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function approveCandidate(importId: string, candidateId: string, businessId: string, payload: OrderPayload) {
  return request<{ already_approved: boolean; order: ConfirmedOrder }>(`/chat-imports/${encodeURIComponent(importId)}/candidates/${encodeURIComponent(candidateId)}/approve`, {
    method: "POST",
    headers: { ...businessHeaders(businessId), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function rejectCandidate(importId: string, candidateId: string, businessId: string) {
  return request<Candidate>(`/chat-imports/${encodeURIComponent(importId)}/candidates/${encodeURIComponent(candidateId)}/reject`, {
    method: "POST",
    headers: businessHeaders(businessId),
  });
}

export function getOrders(businessId: string) {
  return request<ConfirmedOrder[]>("/orders", { headers: businessHeaders(businessId) });
}

export function recordOrderPayment(orderId: string, businessId: string, payment: { amount_minor: number; method: string; notes?: string | null }) {
  return request<ConfirmedOrder>(`/orders/${encodeURIComponent(orderId)}/payments`, {
    method: "POST",
    headers: { ...businessHeaders(businessId), "Content-Type": "application/json" },
    body: JSON.stringify(payment),
  });
}

export function refundOrderPayment(orderId: string, paymentId: string, businessId: string, refund: { amount_minor: number; reason?: string | null }) {
  return request<ConfirmedOrder>(`/orders/${encodeURIComponent(orderId)}/payments/${encodeURIComponent(paymentId)}/refund`, {
    method: "POST",
    headers: { ...businessHeaders(businessId), "Content-Type": "application/json" },
    body: JSON.stringify(refund),
  });
}

export function getCustomers(businessId: string) {
  return request<CustomerSummary[]>("/customers", { headers: businessHeaders(businessId) });
}

export function createCustomer(businessId: string, input: { name: string; phone: string | null }) {
  return request<CustomerSummary>("/customers", { method: "POST", headers: { ...businessHeaders(businessId), "Content-Type": "application/json" }, body: JSON.stringify(input) });
}

export function updateCustomer(businessId: string, customerId: string, input: { name: string; phone: string | null }) {
  return request<CustomerSummary>(`/customers/${encodeURIComponent(customerId)}`, { method: "PATCH", headers: { ...businessHeaders(businessId), "Content-Type": "application/json" }, body: JSON.stringify(input) });
}

export type AssistantReply = {
  answer: string;
  evidence: { order_id: string; customer: string | null; currency: string; total_minor: number | null; paid_minor?: number | null; balance_due_minor?: number | null }[];
  agent: "order_lookup" | "business_insights";
  agent_label: string;
  routing_reason: string;
  thread_id: string;
};

export function askBusinessAssistant(businessId: string, question: string, threadId: string) {
  return request<AssistantReply>("/assistant/messages", {
    method: "POST", headers: { ...businessHeaders(businessId), "Content-Type": "application/json" }, body: JSON.stringify({ question, thread_id: threadId }),
  });
}
