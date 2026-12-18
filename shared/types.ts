export type PaymentMode = "baki" | "cash" | "upi" | "partial";

export interface CatalogItem {
  id: string;
  name: string;
  bengaliName: string;
  category: "Rice & Grains" | "Oil & Ghee" | "Dal & Pulses" | "Dairy & Bakery" | "Staples" | "Household";
  unit: string;
  defaultQty: number;
  pricePerUnit: number;
  aliases: string[];
}

export interface OrderLineItem {
  catalogId: string;
  name: string;
  qty: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  note?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  para: string;
  geniffySpace: string;
  customerLabel: string;
  openingBalance: number;
  currentBalance: number;
  lastOrderAt: string | null;
  tags: string[];
  notes: string;
}

export interface LedgerEntry {
  id: string;
  customerId: string;
  createdAt: string;
  type: "order_baki" | "order_paid" | "order_partial" | "jama";
  particulars: string;
  items?: OrderLineItem[];
  paymentMode: PaymentMode;
  orderTotal?: number;
  paidAmount?: number;
  debit: number;
  credit: number;
  balanceAfter: number;
  sourceMessageId?: string;
  geniffySourceId?: string | null;
  promiseNote?: string | null;
}

export interface DeliveryTask {
  id: string;
  customerId: string;
  customerName: string;
  para: string;
  phone: string;
  itemsSummary: string;
  deliveryWindow: string;
  orderTotal: number;
  dueAdded: number;
  status: "pending" | "dispatched" | "delivered";
  createdAt: string;
  ledgerEntryId: string;
}

export interface InboxMessage {
  id: string;
  customerId: string;
  receivedAt: string;
  channel: "whatsapp" | "counter" | "voice_note";
  rawText: string;
  status: "new" | "confirmed" | "settled" | "archived";
  detectedIntents: Array<"order" | "repeat_order" | "baki" | "payment" | "balance_query" | "preference" | "promise">;
  geniffySourceId?: string | null;
}

export interface MemoryFact {
  id: string;
  customerId: string;
  kind: "pref" | "plan" | "order" | "payment" | "detail";
  text: string;
  quote: string;
  createdAt: string;
  sourceTitle: string;
  externalId: string;
  geniffySourceId: string | null;
  geniffyMemoryId?: number | null;
  syncedToGeniffy: boolean;
  supersededBy?: string | null;
}

export interface ParsedDraft {
  customerId: string;
  rawText: string;
  items: OrderLineItem[];
  unmatchedPhrases: string[];
  isRepeatOrder: boolean;
  isBalanceQuery: boolean;
  detectedPaymentAmount: number | null;
  detectedPartialRatio: number | null;
  detectedPaymentMode: PaymentMode;
  promiseNote: string | null;
  preferenceNotes: string[];
  recalledBriefing: {
    cueUsed: string;
    summary: string;
    preferences: MemoryFact[];
    openPromises: MemoryFact[];
    lastOrderItems: OrderLineItem[];
    citations: Array<{ quote: string; createdAt: string; sourceTitle: string; geniffySourceId: string | null }>;
  };
  estimatedTotal: number;
}

export interface GeniffyStatus {
  configured: boolean;
  connected: boolean;
  region: string;
  shopSpace: string;
  accountName: string | null;
  mode: "geniffy_cloud" | "local_mirror";
  message: string;
  lastRequestId: string | null;
  lastError: string | null;
}

export interface AskKhataResponse {
  question: string;
  scope: "customer" | "shop";
  customerId?: string;
  answer: string | null;
  restraintMessage: string | null;
  citations: Array<{
    customerName: string;
    customerId: string;
    quote: string;
    text: string;
    createdAt: string;
    sourceTitle: string;
    geniffySourceId: string | null;
  }>;
  geniffyUsed: boolean;
  requestId: string | null;
}

export interface ShopBootstrapData {
  shop: {
    name: string;
    bengaliName: string;
    owner: string;
    address: string;
    shiftLabel: string;
    geniffySpace: string;
  };
  customers: Customer[];
  catalog: CatalogItem[];
  messages: InboxMessage[];
  ledger: LedgerEntry[];
  deliveries: DeliveryTask[];
  memories: MemoryFact[];
  geniffy: GeniffyStatus;
}
