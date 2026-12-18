import fs from "node:fs";
import path from "node:path";
import type {
  Customer,
  DeliveryTask,
  InboxMessage,
  LedgerEntry,
  MemoryFact,
  OrderLineItem,
  PaymentMode,
} from "../../shared/types.js";

export const SHOP_GENIFFY_SPACE = "parar_khata_rk_saha_sons";

export function customerSpaceName(customerId: string): string {
  return `parar_khata_${customerId}`;
}

export interface KhataDatabase {
  shop: {
    name: string;
    bengaliName: string;
    owner: string;
    address: string;
    shiftLabel: string;
    geniffySpace: string;
  };
  customers: Customer[];
  messages: InboxMessage[];
  ledger: LedgerEntry[];
  deliveries: DeliveryTask[];
  memories: MemoryFact[];
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "khata-store.json");

function createSeedDatabase(): KhataDatabase {
  return {
    shop: {
      name: "R.K. Saha & Sons Mudikhana",
      bengaliName: "আর. কে. সাহা এন্ড সন্স মুদিখানা",
      owner: "Ratan Kumar Saha",
      address: "18B Ballygunge Place, Kolkata 700019",
      shiftLabel: "Evening Counter · Morning Shift Handoff Ready",
      geniffySpace: SHOP_GENIFFY_SPACE,
    },
    customers: [
      {
        id: "cust_subhashis",
        name: "Subhashis Chatterjee",
        phone: "+91 98304 21840",
        para: "Ballygunge Place, Lane 2",
        geniffySpace: customerSpaceName("cust_subhashis"),
        customerLabel: "cust_subhashis",
        openingBalance: 0,
        currentBalance: 450,
        lastOrderAt: "2026-12-14T19:15:00+05:30",
        tags: ["Regular", "₹450 Baki"],
        notes: "Prefers evening delivery after 7 PM; sealed Fortune bottle only.",
      },
      {
        id: "cust_ananya",
        name: "Ananya Mukherjee",
        phone: "+91 98311 54092",
        para: "Gariahat Road, Flat 3A",
        geniffySpace: customerSpaceName("cust_ananya"),
        customerLabel: "cust_ananya",
        openingBalance: 0,
        currentBalance: 416,
        lastOrderAt: "2026-12-15T11:30:00+05:30",
        tags: ["Morning Milk", "UPI Preferred"],
        notes: "Takes 2 packets Amul Taaza every morning; prefers Gobindobhog for Sundays.",
      },
      {
        id: "cust_ramesh",
        name: "Ramesh Agarwal",
        phone: "+91 98300 77319",
        para: "Ekbalpore / Rashbehari Ave",
        geniffySpace: customerSpaceName("cust_ramesh"),
        customerLabel: "cust_ramesh",
        openingBalance: 0,
        currentBalance: 1380,
        lastOrderAt: "2026-12-12T17:45:00+05:30",
        tags: ["Monthly Khata", "Bulk Atta"],
        notes: "Settles full khata on the 5th of every month; son Raju picks up.",
      },
      {
        id: "cust_sufia",
        name: "Sufia Begum",
        phone: "+91 98742 66105",
        para: "Park Circus 7-Point, Block C",
        geniffySpace: customerSpaceName("cust_sufia"),
        customerLabel: "cust_sufia",
        openingBalance: 0,
        currentBalance: 290,
        lastOrderAt: "2026-12-16T18:10:00+05:30",
        tags: ["Regular", "WhatsApp Order"],
        notes: "No loose spices or loose oil; prefers Dhara pouch if Fortune out of stock.",
      },
      {
        id: "cust_tapas",
        name: "Tapas Mondal",
        phone: "+91 90518 33491",
        para: "Kasba Bosepukur",
        geniffySpace: customerSpaceName("cust_tapas"),
        customerLabel: "cust_tapas",
        openingBalance: 0,
        currentBalance: 0,
        lastOrderAt: "2026-12-13T10:05:00+05:30",
        tags: ["Zero Baki", "Cash / UPI"],
        notes: "Always pays immediately via UPI.",
      },
    ],
    messages: [
      {
        id: "msg_101",
        customerId: "cust_subhashis",
        receivedAt: "2026-12-14T19:05:00+05:30",
        channel: "whatsapp",
        rawText:
          "Dada 5kg miniket chal, 1L fortune kachi ghani bottle, 1kg musur dal, 5kg aashirvaad atta, 1kg aloo, 1 pkt tata salt pathiye dao. Loose oil pathaben na, delivery after 7pm ground floor gate. Half UPI korchhi (₹450), baki ₹450 Sunday debo.",
        status: "confirmed",
        detectedIntents: ["order", "baki", "payment", "preference", "promise"],
        geniffySourceId: "seed_src_101",
      },
      {
        id: "msg_102",
        customerId: "cust_ananya",
        receivedAt: "2026-12-15T11:20:00+05:30",
        channel: "whatsapp",
        rawText: "Ratan da, 2 pkt amul taaza, 1kg gobindobhog chal ar 2 pkt marie gold. Baki te rakhun, bikal-e UPI korbo.",
        status: "confirmed",
        detectedIntents: ["order", "baki"],
        geniffySourceId: "seed_src_102",
      },
      {
        id: "msg_103",
        customerId: "cust_ramesh",
        receivedAt: "2026-12-12T17:30:00+05:30",
        channel: "whatsapp",
        rawText: "10kg aashirvaad atta, 5kg miniket chal, 2L fortune mustard oil, 2kg chini. Mera beta Raju le jayega, khata me likh dena.",
        status: "confirmed",
        detectedIntents: ["order", "baki", "preference"],
        geniffySourceId: "seed_src_103",
      },
      {
        id: "msg_104",
        customerId: "cust_sufia",
        receivedAt: "2026-12-16T18:00:00+05:30",
        channel: "whatsapp",
        rawText: "Bhai 1L dhara tel, 1kg musur dal, 1 pkt tata salt pathiye dao. Baki rakhis.",
        status: "confirmed",
        detectedIntents: ["order", "baki"],
        geniffySourceId: "seed_src_104",
      },
      {
        id: "msg_105",
        customerId: "cust_subhashis",
        receivedAt: "2026-12-18T18:45:00+05:30",
        channel: "whatsapp",
        rawText: "Dada same as last time, plus 2 kg atta. Koto baki achhe?",
        status: "new",
        detectedIntents: ["repeat_order", "order", "balance_query"],
        geniffySourceId: null,
      },
    ],
    ledger: [
      {
        id: "led_203",
        customerId: "cust_subhashis",
        createdAt: "2026-12-14T19:15:00+05:30",
        type: "order_partial",
        particulars: "5kg Miniket, 1L Fortune Oil, 1kg Musur Dal, 5kg Atta, 1kg Aloo, 1pkt Salt (Total ₹900 · Paid ₹450 UPI)",
        items: [
          { catalogId: "miniket-chal", name: "Miniket Rice (Burdwan)", qty: 5, unit: "kg", unitPrice: 64, totalPrice: 320 },
          { catalogId: "fortune-mustard-oil", name: "Fortune Kachi Ghani Mustard Oil", qty: 1, unit: "L", unitPrice: 168, totalPrice: 168 },
          { catalogId: "musur-dal", name: "Desi Musur Dal", qty: 1, unit: "kg", unitPrice: 112, totalPrice: 112 },
          { catalogId: "aashirvaad-atta", name: "Aashirvaad Whole Wheat Atta", qty: 5, unit: "kg", unitPrice: 48, totalPrice: 240 },
          { catalogId: "jyoti-aloo", name: "Jyoti Potato (Aloo)", qty: 1, unit: "kg", unitPrice: 32, totalPrice: 32 },
          { catalogId: "tata-salt", name: "Tata Salt (1 kg)", qty: 1, unit: "pkt", unitPrice: 28, totalPrice: 28 },
        ],
        paymentMode: "partial",
        orderTotal: 900,
        paidAmount: 450,
        debit: 900,
        credit: 450,
        balanceAfter: 450,
        sourceMessageId: "msg_101",
        geniffySourceId: "seed_src_101",
        promiseNote: "Promised remaining ₹450 on Sunday",
      },
      {
        id: "led_204",
        customerId: "cust_ananya",
        createdAt: "2026-12-15T11:30:00+05:30",
        type: "order_baki",
        particulars: "2pkt Amul Taaza, 1kg Gobindobhog Rice, 2pkt Marie Gold, Tata Tea Gold",
        items: [
          { catalogId: "amul-taaza", name: "Amul Taaza Toned Milk (500ml)", qty: 2, unit: "pkt", unitPrice: 28, totalPrice: 56 },
          { catalogId: "gobindobhog-chal", name: "Gobindobhog Rice", qty: 1, unit: "kg", unitPrice: 118, totalPrice: 118 },
          { catalogId: "marie-gold", name: "Britannia Marie Gold", qty: 2, unit: "pkt", unitPrice: 35, totalPrice: 70 },
          { catalogId: "tata-tea-gold", name: "Tata Tea Gold (250g)", qty: 1, unit: "pkt", unitPrice: 155, totalPrice: 155 },
        ],
        paymentMode: "baki",
        orderTotal: 416,
        paidAmount: 0,
        debit: 416,
        credit: 0,
        balanceAfter: 416,
        sourceMessageId: "msg_102",
        geniffySourceId: "seed_src_102",
      },
      {
        id: "led_205",
        customerId: "cust_ramesh",
        createdAt: "2026-12-12T17:45:00+05:30",
        type: "order_baki",
        particulars: "10kg Aashirvaad Atta, 5kg Miniket Rice, 2L Fortune Oil, 2kg Sugar, 1kg Surf Excel",
        items: [
          { catalogId: "aashirvaad-atta", name: "Aashirvaad Whole Wheat Atta", qty: 10, unit: "kg", unitPrice: 48, totalPrice: 480 },
          { catalogId: "miniket-chal", name: "Miniket Rice (Burdwan)", qty: 5, unit: "kg", unitPrice: 64, totalPrice: 320 },
          { catalogId: "fortune-mustard-oil", name: "Fortune Kachi Ghani Mustard Oil", qty: 2, unit: "L", unitPrice: 168, totalPrice: 336 },
          { catalogId: "chini-sugar", name: "Refined Sugar (Chini)", qty: 2, unit: "kg", unitPrice: 48, totalPrice: 96 },
          { catalogId: "surf-excel", name: "Surf Excel Easy Wash (1 kg)", qty: 1, unit: "pkt", unitPrice: 138, totalPrice: 138 },
        ],
        paymentMode: "baki",
        orderTotal: 1380,
        paidAmount: 0,
        debit: 1380,
        credit: 0,
        balanceAfter: 1380,
        sourceMessageId: "msg_103",
        geniffySourceId: "seed_src_103",
        promiseNote: "Monthly settlement on 5th",
      },
      {
        id: "led_206",
        customerId: "cust_sufia",
        createdAt: "2026-12-16T18:10:00+05:30",
        type: "order_baki",
        particulars: "1L Dhara Mustard Oil, 1kg Musur Dal, 1pkt Tata Salt",
        items: [
          { catalogId: "dhara-mustard-oil", name: "Dhara Mustard Oil Pouch", qty: 1, unit: "L", unitPrice: 158, totalPrice: 158 },
          { catalogId: "musur-dal", name: "Desi Musur Dal", qty: 1, unit: "kg", unitPrice: 112, totalPrice: 112 },
          { catalogId: "tata-salt", name: "Tata Salt (1 kg)", qty: 1, unit: "pkt", unitPrice: 28, totalPrice: 28 },
        ],
        paymentMode: "baki",
        orderTotal: 290,
        paidAmount: 0,
        debit: 290,
        credit: 0,
        balanceAfter: 290,
        sourceMessageId: "msg_104",
        geniffySourceId: "seed_src_104",
      },
    ],
    deliveries: [
      {
        id: "del_101",
        customerId: "cust_ananya",
        customerName: "Ananya Mukherjee",
        para: "Gariahat Road, Flat 3A",
        phone: "+91 98311 54092",
        itemsSummary: "2pkt Amul Taaza, 1kg Gobindobhog Rice, 2pkt Marie Gold",
        deliveryWindow: "Morning slot (7 AM – 9 AM)",
        orderTotal: 416,
        dueAdded: 416,
        status: "pending",
        createdAt: "2026-12-18T08:30:00+05:30",
        ledgerEntryId: "led_204",
      },
      {
        id: "del_102",
        customerId: "cust_sufia",
        customerName: "Sufia Begum",
        para: "Park Circus 7-Point, Block C",
        phone: "+91 98742 66105",
        itemsSummary: "1L Dhara Mustard Oil, 1kg Musur Dal, 1pkt Tata Salt",
        deliveryWindow: "Evening delivery (sealed packs only)",
        orderTotal: 290,
        dueAdded: 290,
        status: "dispatched",
        createdAt: "2026-12-18T17:15:00+05:30",
        ledgerEntryId: "led_206",
      },
    ],
    memories: [
      {
        id: "mem_301",
        customerId: "cust_subhashis",
        kind: "pref",
        text: "Subhashis Chatterjee strictly wants sealed Fortune Kachi Ghani 1L bottle (never loose oil) and prefers Burdwan Miniket Rice (5kg packs).",
        quote: "Loose oil pathaben na, 5kg miniket chal, 1L fortune kachi ghani bottle",
        createdAt: "2026-12-14T19:05:00+05:30",
        sourceTitle: "WhatsApp Order · 14 Dec",
        externalId: "seed_pref_subhashis_1",
        geniffySourceId: "seed_src_101",
        syncedToGeniffy: false,
      },
      {
        id: "mem_302",
        customerId: "cust_subhashis",
        kind: "pref",
        text: "Deliver Subhashis Chatterjee's orders only after 7 PM at the ground floor gate (Ballygunge Place Lane 2).",
        quote: "delivery after 7pm ground floor gate",
        createdAt: "2026-12-14T19:05:00+05:30",
        sourceTitle: "WhatsApp Order · 14 Dec",
        externalId: "seed_pref_subhashis_2",
        geniffySourceId: "seed_src_101",
        syncedToGeniffy: false,
      },
      {
        id: "mem_303",
        customerId: "cust_subhashis",
        kind: "plan",
        text: "Subhashis Chatterjee paid ₹450 via UPI on 14 Dec (out of ₹900) and promised to pay remaining ₹450 baki on Sunday.",
        quote: "Half UPI korchhi (₹450), baki ₹450 Sunday debo.",
        createdAt: "2026-12-14T19:05:00+05:30",
        sourceTitle: "WhatsApp Order · 14 Dec",
        externalId: "seed_plan_subhashis_1",
        geniffySourceId: "seed_src_101",
        syncedToGeniffy: false,
      },
      {
        id: "mem_304",
        customerId: "cust_ananya",
        kind: "pref",
        text: "Ananya Mukherjee prefers Amul Taaza 500ml milk packets (2 pkts) and Gobindobhog rice for weekend cooking.",
        quote: "2 pkt amul taaza, 1kg gobindobhog chal ar 2 pkt marie gold",
        createdAt: "2026-12-15T11:20:00+05:30",
        sourceTitle: "WhatsApp Order · 15 Dec",
        externalId: "seed_pref_ananya_1",
        geniffySourceId: "seed_src_102",
        syncedToGeniffy: false,
      },
      {
        id: "mem_305",
        customerId: "cust_ramesh",
        kind: "pref",
        text: "Ramesh Agarwal's son Raju picks up counter orders (10kg Aashirvaad Atta, 5kg Miniket, 2L Fortune Oil); khata settles monthly on the 5th.",
        quote: "Mera beta Raju le jayega, khata me likh dena.",
        createdAt: "2026-12-12T17:30:00+05:30",
        sourceTitle: "WhatsApp Order · 12 Dec",
        externalId: "seed_pref_ramesh_1",
        geniffySourceId: "seed_src_103",
        syncedToGeniffy: false,
      },
      {
        id: "mem_306",
        customerId: "cust_sufia",
        kind: "pref",
        text: "Sufia Begum buys 1L Dhara Mustard Oil pouch and Desi Musur Dal on WhatsApp khata.",
        quote: "1L dhara tel, 1kg musur dal, 1 pkt tata salt pathiye dao. Baki rakhis.",
        createdAt: "2026-12-16T18:00:00+05:30",
        sourceTitle: "WhatsApp Order · 16 Dec",
        externalId: "seed_pref_sufia_1",
        geniffySourceId: "seed_src_104",
        syncedToGeniffy: false,
      },
    ],
  };
}

export class KhataStore {
  private db: KhataDatabase;
  private dbPath: string;

  constructor(customPath?: string) {
    this.dbPath = customPath ?? DB_PATH;
    this.db = this.load();
  }

  private ensureDir(): void {
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  private load(): KhataDatabase {
    this.ensureDir();
    if (!fs.existsSync(this.dbPath)) {
      const seed = createSeedDatabase();
      this.writeAtomic(seed);
      return seed;
    }

    try {
      const raw = fs.readFileSync(this.dbPath, "utf8");
      const parsed = JSON.parse(raw) as KhataDatabase;
      if (!parsed || !Array.isArray(parsed.customers) || !Array.isArray(parsed.ledger)) {
        throw new Error("Invalid store shape");
      }
      if (!Array.isArray(parsed.deliveries)) {
        parsed.deliveries = [];
      }
      if (!parsed.shop.geniffySpace) {
        parsed.shop.geniffySpace = SHOP_GENIFFY_SPACE;
      }
      for (const c of parsed.customers) {
        c.geniffySpace = customerSpaceName(c.id);
      }
      return parsed;
    } catch {
      const seed = createSeedDatabase();
      this.writeAtomic(seed);
      return seed;
    }
  }

  private writeAtomic(data: KhataDatabase): void {
    this.ensureDir();
    const tmpPath = `${this.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(tmpPath, this.dbPath);
  }

  private persist(): void {
    this.writeAtomic(this.db);
  }

  save(): void {
    this.persist();
  }

  getAll(): KhataDatabase {
    return this.db;
  }

  resetToSeed(): KhataDatabase {
    this.db = createSeedDatabase();
    this.persist();
    return this.db;
  }

  getCustomer(customerId: string): Customer | undefined {
    return this.db.customers.find((c) => c.id === customerId);
  }

  addCustomer(input: { name: string; phone: string; para: string; notes?: string }): Customer {
    const slug = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 24);
    const id = `cust_${slug}_${Date.now().toString(36).slice(-4)}`;
    const customer: Customer = {
      id,
      name: input.name.trim(),
      phone: input.phone.trim(),
      para: input.para.trim() || "Ballygunge Para",
      geniffySpace: customerSpaceName(id),
      customerLabel: id,
      openingBalance: 0,
      currentBalance: 0,
      lastOrderAt: null,
      tags: ["New Customer"],
      notes: input.notes?.trim() ?? "",
    };
    this.db.customers.unshift(customer);
    this.persist();
    return customer;
  }

  getCustomerLastOrderItems(customerId: string): OrderLineItem[] {
    const entries = this.db.ledger
      .filter((l) => l.customerId === customerId && l.items && l.items.length > 0)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return entries[0]?.items ?? [];
  }

  addInboxMessage(msg: Omit<InboxMessage, "id">): InboxMessage {
    const created: InboxMessage = {
      ...msg,
      id: `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    };
    this.db.messages.unshift(created);
    this.persist();
    return created;
  }

  markMessageStatus(messageId: string, status: InboxMessage["status"], geniffySourceId?: string | null): void {
    const msg = this.db.messages.find((m) => m.id === messageId);
    if (!msg) return;
    msg.status = status;
    if (geniffySourceId !== undefined) {
      msg.geniffySourceId = geniffySourceId;
    }
    this.persist();
  }

  recordOrder(params: {
    customerId: string;
    items: OrderLineItem[];
    paymentMode: PaymentMode;
    paidNow?: number;
    sourceMessageId?: string;
    geniffySourceId?: string | null;
    promiseNote?: string | null;
    deliveryWindow?: string;
    noteSuffix?: string;
  }): { ledgerEntry: LedgerEntry; delivery: DeliveryTask } {
    const customer = this.getCustomer(params.customerId);
    if (!customer) {
      throw new Error(`Customer not found: ${params.customerId}`);
    }

    const totalAmount = params.items.reduce((sum, item) => sum + Math.round(item.totalPrice), 0);
    const now = new Date().toISOString();

    let paidAmount = 0;
    if (params.paymentMode === "cash" || params.paymentMode === "upi") {
      paidAmount = totalAmount;
    } else if (params.paymentMode === "partial") {
      const requested = Math.round(Number(params.paidNow ?? Math.round(totalAmount / 2)));
      paidAmount = Math.max(0, Math.min(totalAmount, requested));
    }

    const dueAdded = Math.max(0, totalAmount - paidAmount);
    const balanceAfter = Math.max(0, customer.currentBalance + dueAdded);

    const summaryItems = params.items
      .map((i) => `${i.qty}${i.unit} ${i.name.split(" (")[0]}`)
      .join(", ");

    let particulars = params.noteSuffix ? `${summaryItems} (${params.noteSuffix})` : summaryItems;
    if (params.paymentMode === "partial") {
      particulars = `${summaryItems} (Total ₹${totalAmount} · Paid ₹${paidAmount} · Baki ₹${dueAdded})`;
    }

    const entryType: LedgerEntry["type"] =
      params.paymentMode === "partial"
        ? "order_partial"
        : dueAdded > 0
          ? "order_baki"
          : "order_paid";

    const entry: LedgerEntry = {
      id: `led_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      customerId: customer.id,
      createdAt: now,
      type: entryType,
      particulars,
      items: params.items,
      paymentMode: params.paymentMode,
      orderTotal: totalAmount,
      paidAmount,
      debit: totalAmount,
      credit: paidAmount,
      balanceAfter,
      sourceMessageId: params.sourceMessageId,
      geniffySourceId: params.geniffySourceId ?? null,
      promiseNote: params.promiseNote ?? null,
    };

    customer.currentBalance = balanceAfter;
    customer.lastOrderAt = now;
    this.db.ledger.unshift(entry);

    const delivery: DeliveryTask = {
      id: `del_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      customerId: customer.id,
      customerName: customer.name,
      para: customer.para,
      phone: customer.phone,
      itemsSummary: summaryItems,
      deliveryWindow: params.deliveryWindow || customer.notes || "Standard counter / para delivery",
      orderTotal: totalAmount,
      dueAdded,
      status: "pending",
      createdAt: now,
      ledgerEntryId: entry.id,
    };
    this.db.deliveries.unshift(delivery);

    if (params.sourceMessageId) {
      const msg = this.db.messages.find((m) => m.id === params.sourceMessageId);
      if (msg) {
        msg.status = "confirmed";
        if (params.geniffySourceId) msg.geniffySourceId = params.geniffySourceId;
      }
    }

    this.persist();
    return { ledgerEntry: entry, delivery };
  }

  toggleDeliveryStatus(deliveryId: string, status: DeliveryTask["status"]): DeliveryTask | null {
    const task = this.db.deliveries.find((d) => d.id === deliveryId);
    if (!task) return null;
    task.status = status;
    this.persist();
    return task;
  }

  recordPayment(params: {
    customerId: string;
    amount: number;
    paymentMode: "cash" | "upi";
    note?: string;
    sourceMessageId?: string;
    geniffySourceId?: string | null;
  }): LedgerEntry {
    const customer = this.getCustomer(params.customerId);
    if (!customer) {
      throw new Error(`Customer not found: ${params.customerId}`);
    }

    const cleanAmount = Math.max(1, Math.round(params.amount));
    const balanceAfter = Math.max(0, customer.currentBalance - cleanAmount);
    const now = new Date().toISOString();

    const entry: LedgerEntry = {
      id: `led_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      customerId: customer.id,
      createdAt: now,
      type: "jama",
      particulars: params.note?.trim()
        ? `Jama (${params.paymentMode.toUpperCase()}): ${params.note.trim()}`
        : `Jama received via ${params.paymentMode.toUpperCase()}`,
      paymentMode: params.paymentMode,
      debit: 0,
      credit: cleanAmount,
      balanceAfter,
      sourceMessageId: params.sourceMessageId,
      geniffySourceId: params.geniffySourceId ?? null,
    };

    customer.currentBalance = balanceAfter;
    this.db.ledger.unshift(entry);

    if (params.sourceMessageId) {
      const msg = this.db.messages.find((m) => m.id === params.sourceMessageId);
      if (msg) msg.status = "settled";
    }

    this.persist();
    return entry;
  }

  addMemoryFact(fact: Omit<MemoryFact, "id">): MemoryFact {
    const created: MemoryFact = {
      ...fact,
      id: `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    };
    this.db.memories.unshift(created);
    this.persist();
    return created;
  }

  updateMemoryFact(factId: string, newText: string, geniffySourceId?: string | null): MemoryFact | null {
    const old = this.db.memories.find((m) => m.id === factId);
    if (!old) return null;

    const corrected: MemoryFact = {
      id: `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      customerId: old.customerId,
      kind: old.kind,
      text: newText.trim(),
      quote: `Shopkeeper correction: "${newText.trim()}"`,
      createdAt: new Date().toISOString(),
      sourceTitle: "Shopkeeper Khata Correction",
      externalId: `correction_${factId}_${Date.now().toString(36)}`,
      geniffySourceId: geniffySourceId ?? null,
      syncedToGeniffy: Boolean(geniffySourceId),
    };

    old.supersededBy = corrected.id;
    this.db.memories.unshift(corrected);
    this.persist();
    return corrected;
  }

  getCustomerMemories(customerId: string, includeSuperseded = false): MemoryFact[] {
    return this.db.memories.filter(
      (m) => m.customerId === customerId && (includeSuperseded || !m.supersededBy)
    );
  }

  clearCustomerMemories(customerId: string): number {
    const before = this.db.memories.length;
    this.db.memories = this.db.memories.filter((m) => m.customerId !== customerId);
    const removed = before - this.db.memories.length;
    this.persist();
    return removed;
  }
}
