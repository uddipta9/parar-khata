import type {
  AskKhataResponse,
  Customer,
  DeliveryTask,
  GeniffyStatus,
  LedgerEntry,
  MemoryFact,
  OrderLineItem,
  ParsedDraft,
  PaymentMode,
  ShopBootstrapData,
} from "../../shared/types.js";

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function fetchBootstrap(): Promise<ShopBootstrapData> {
  return apiJson<ShopBootstrapData>("/api/bootstrap");
}

export function createCustomer(input: {
  name: string;
  phone: string;
  para: string;
  notes?: string;
}): Promise<{ customer: Customer }> {
  return apiJson<{ customer: Customer }>("/api/customers", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function ingestWhatsAppMessage(input: {
  customerId: string;
  rawText: string;
  channel?: "whatsapp" | "counter" | "voice_note";
}): Promise<{ message: ShopBootstrapData["messages"][number]; savedFacts: MemoryFact[] }> {
  return apiJson("/api/messages/ingest", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function parseWhatsAppDraft(input: {
  customerId: string;
  rawText: string;
}): Promise<{ draft: ParsedDraft }> {
  return apiJson<{ draft: ParsedDraft }>("/api/messages/parse", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function confirmOrder(input: {
  customerId: string;
  items: OrderLineItem[];
  paymentMode: PaymentMode;
  paidNow?: number;
  sourceMessageId?: string;
  rawText?: string;
  promiseNote?: string | null;
  preferenceNotes?: string[];
}): Promise<{ ledgerEntry: LedgerEntry; delivery: DeliveryTask; customer: Customer; savedFacts: MemoryFact[] }> {
  return apiJson("/api/orders/confirm", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateDeliveryStatus(
  deliveryId: string,
  status: DeliveryTask["status"]
): Promise<{ delivery: DeliveryTask }> {
  return apiJson(`/api/deliveries/${encodeURIComponent(deliveryId)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function recordPayment(input: {
  customerId: string;
  amount: number;
  paymentMode: "cash" | "upi";
  note?: string;
  sourceMessageId?: string;
}): Promise<{ ledgerEntry: LedgerEntry; customer: Customer; savedFact: MemoryFact }> {
  return apiJson("/api/payments/record", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function addCustomerMemory(input: {
  customerId: string;
  kind: "pref" | "plan" | "detail";
  text: string;
}): Promise<{ fact: MemoryFact }> {
  return apiJson("/api/memories/add", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function correctCustomerMemory(input: {
  customerId: string;
  factId: string;
  newText: string;
}): Promise<{ fact: MemoryFact }> {
  return apiJson("/api/memories/correct", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function forgetCustomerMemory(customerId: string): Promise<{
  ok: boolean;
  removedLocal: number;
  forgotRemote: boolean;
}> {
  return apiJson("/api/memories/forget", {
    method: "POST",
    body: JSON.stringify({ customerId }),
  });
}

export function askKhataMemory(input: {
  question: string;
  scope: "customer" | "shop";
  customerId?: string;
}): Promise<AskKhataResponse> {
  return apiJson<AskKhataResponse>("/api/ask", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function configureGeniffy(input: {
  apiKey: string;
  region?: string;
}): Promise<{ status: GeniffyStatus }> {
  return apiJson("/api/geniffy/config", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function syncGeniffyMemories(): Promise<{ synced: number; failed: number; status: GeniffyStatus }> {
  return apiJson("/api/geniffy/sync", {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function resetDemoData(): Promise<{ ok: boolean }> {
  return apiJson("/api/demo/reset", {
    method: "POST",
    body: JSON.stringify({}),
  });
}
