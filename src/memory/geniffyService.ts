import { Geniffy, GeniffyError, type Region } from "geniffy";
import type {
  AskKhataResponse,
  Customer,
  GeniffyStatus,
  MemoryFact,
  OrderLineItem,
} from "../../shared/types.js";
import { SHOP_GENIFFY_SPACE, type KhataStore } from "../server/store.js";

export class GeniffyMemoryService {
  private client: Geniffy | null = null;
  private apiKey: string;
  private region: Region;
  private initializedSpaces = new Set<string>();
  private lastRequestId: string | null = null;
  private lastError: string | null = null;
  private cachedAccountName: string | null = null;
  private lastVerifyAt = 0;
  private connected = false;

  constructor(private store: KhataStore) {
    this.apiKey = (process.env.GENIFFY_API_KEY ?? "").trim();
    const reg = (process.env.GENIFFY_REGION ?? "in").trim().toLowerCase();
    this.region = reg === "eu" ? "eu" : "in";
    if (this.apiKey.length > 0) {
      this.client = new Geniffy({
        apiKey: this.apiKey,
        region: this.region,
        timeout: 8000,
        maxRetries: 1,
      });
    }
  }

  reconfigure(apiKey: string, region?: string): void {
    this.apiKey = apiKey.trim();
    if (region) {
      this.region = region.trim().toLowerCase() === "eu" ? "eu" : "in";
    }
    this.initializedSpaces.clear();
    this.cachedAccountName = null;
    this.lastVerifyAt = 0;
    this.lastError = null;
    this.connected = false;
    if (this.apiKey.length > 0) {
      this.client = new Geniffy({
        apiKey: this.apiKey,
        region: this.region,
        timeout: 8000,
        maxRetries: 1,
      });
    } else {
      this.client = null;
    }
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  private captureError(err: unknown): string {
    if (err instanceof GeniffyError) {
      if (err.requestId) this.lastRequestId = err.requestId;
      this.lastError = err.message;
      return err.message;
    }
    const msg = err instanceof Error ? err.message : String(err);
    this.lastError = msg;
    return msg;
  }

  async getStatus(forceRefresh = false): Promise<GeniffyStatus> {
    if (!this.client) {
      return {
        configured: false,
        connected: false,
        region: this.region,
        shopSpace: SHOP_GENIFFY_SPACE,
        accountName: null,
        mode: "local_mirror",
        message: "GENIFFY_API_KEY not set — running with persistent local Khata mirror",
        lastRequestId: this.lastRequestId,
        lastError: this.lastError,
      };
    }

    const now = Date.now();
    if (!forceRefresh && now - this.lastVerifyAt < 30_000 && this.cachedAccountName !== null) {
      return {
        configured: true,
        connected: this.connected,
        region: this.region,
        shopSpace: SHOP_GENIFFY_SPACE,
        accountName: this.cachedAccountName,
        mode: this.connected ? "geniffy_cloud" : "local_mirror",
        message: this.connected
          ? `Connected to Geniffy Cloud (${this.region.toUpperCase()})`
          : `Geniffy fallback active: ${this.lastError ?? "unreachable"}`,
        lastRequestId: this.lastRequestId,
        lastError: this.lastError,
      };
    }

    try {
      const me = await this.client.me();
      this.connected = true;
      this.cachedAccountName = me.name ?? me.memory ?? "Geniffy Account";
      this.lastError = null;
      this.lastVerifyAt = now;
      return {
        configured: true,
        connected: true,
        region: this.region,
        shopSpace: SHOP_GENIFFY_SPACE,
        accountName: this.cachedAccountName,
        mode: "geniffy_cloud",
        message: `Connected to Geniffy Cloud (${this.region.toUpperCase()})`,
        lastRequestId: this.lastRequestId,
        lastError: null,
      };
    } catch (err) {
      this.connected = false;
      this.lastVerifyAt = now;
      const errMsg = this.captureError(err);
      return {
        configured: true,
        connected: false,
        region: this.region,
        shopSpace: SHOP_GENIFFY_SPACE,
        accountName: null,
        mode: "local_mirror",
        message: `Geniffy API unreachable (${errMsg}) — local Khata mirror active`,
        lastRequestId: this.lastRequestId,
        lastError: errMsg,
      };
    }
  }

  /**
   * Rulebook + PS-02: Never mix users in one space. Each customer gets an isolated Geniffy space
   * under the shop namespace (`parar_khata_<customer_id>`).
   */
  private async ensureCustomerSpace(customer: Customer): Promise<Geniffy | null> {
    if (!this.client) return null;
    const mem = this.client.space(customer.geniffySpace);
    if (!this.initializedSpaces.has(customer.geniffySpace)) {
      try {
        await mem.setTimezone("+05:30", { dateOrder: "DMY" });
        await mem.setPerson(customer.name, {
          about: `Shop customer at ${customer.para}, phone ${customer.phone}.`,
        });
        this.initializedSpaces.add(customer.geniffySpace);
      } catch (err) {
        this.captureError(err);
      }
    }
    return mem;
  }

  async forgetCustomerMemory(customer: Customer): Promise<{ removedLocal: number; forgotRemote: boolean }> {
    let forgotRemote = false;
    if (this.client) {
      try {
        await this.client.forgetSpace(customer.geniffySpace);
        this.initializedSpaces.delete(customer.geniffySpace);
        forgotRemote = true;
        this.connected = true;
      } catch (err) {
        this.captureError(err);
      }
    }
    const removedLocal = this.store.clearCustomerMemories(customer.id);
    return { removedLocal, forgotRemote };
  }

  async saveFact(params: {
    customer: Customer;
    kind: MemoryFact["kind"];
    text: string;
    quote: string;
    sourceTitle: string;
    externalId: string;
    saidAt?: string;
    labels?: Record<string, string>;
  }): Promise<MemoryFact> {
    let geniffySourceId: string | null = null;
    let syncedToGeniffy = false;
    const datedIso = params.saidAt ?? new Date().toISOString();

    const mem = await this.ensureCustomerSpace(params.customer);
    if (mem) {
      try {
        const source = await mem.memories.add({
          text: params.text,
          title: `${params.customer.name} · ${params.sourceTitle}`,
          externalId: params.externalId,
          saidAt: datedIso,
          labels: {
            shop: SHOP_GENIFFY_SPACE,
            customer_id: params.customer.id,
            channel: "whatsapp",
            kind: params.kind,
            ...(params.labels ?? {}),
          },
          timezone: "+05:30",
        });
        geniffySourceId = source.id;
        syncedToGeniffy = true;
        this.connected = true;
        this.lastError = null;
      } catch (err) {
        this.captureError(err);
      }
    }

    return this.store.addMemoryFact({
      customerId: params.customer.id,
      kind: params.kind,
      text: params.text,
      quote: params.quote,
      createdAt: datedIso,
      sourceTitle: params.sourceTitle,
      externalId: params.externalId,
      geniffySourceId,
      syncedToGeniffy,
    });
  }

  async correctFact(customer: Customer, factId: string, newText: string): Promise<MemoryFact | null> {
    const existing = this.store.getAll().memories.find((m) => m.id === factId);
    if (!existing) return null;

    let geniffySourceId: string | null = null;
    const mem = await this.ensureCustomerSpace(customer);
    if (mem) {
      try {
        if (existing.geniffyMemoryId) {
          const res = await mem.memories.correct(existing.geniffyMemoryId, newText);
          geniffySourceId = res.source.id;
        } else {
          const source = await mem.memories.add({
            text: `Updated khata record for ${customer.name} (replaces "${existing.text}"): ${newText}`,
            title: `${customer.name} · Khata Correction`,
            externalId: `correction_${factId}_${Date.now().toString(36)}`,
            saidAt: new Date().toISOString(),
            labels: {
              shop: SHOP_GENIFFY_SPACE,
              customer_id: customer.id,
              channel: "counter",
              kind: existing.kind,
              correction: "true",
            },
            timezone: "+05:30",
          });
          geniffySourceId = source.id;
        }
        this.connected = true;
      } catch (err) {
        this.captureError(err);
      }
    }

    return this.store.updateMemoryFact(factId, newText, geniffySourceId);
  }

  /**
   * PS-02 requirement: call correct() when a payment arrives or an order changes so open due/promise stays accurate.
   */
  async updateActiveBalanceMemory(customer: Customer, reason: string): Promise<void> {
    const openPlan = this.store
      .getCustomerMemories(customer.id)
      .find((m) => m.kind === "plan");

    const updatedText =
      customer.currentBalance === 0
        ? `${customer.name} settled all pending khata dues (${reason}). Current pending baki: ₹0.`
        : `${customer.name} updated khata balance after ${reason}. Current pending baki: ₹${customer.currentBalance}.`;

    if (openPlan) {
      await this.correctFact(customer, openPlan.id, updatedText);
    } else {
      await this.saveFact({
        customer,
        kind: "plan",
        text: updatedText,
        quote: reason,
        sourceTitle: "Khata Balance Update",
        externalId: `bal_update_${customer.id}_${Date.now().toString(36)}`,
      });
    }
  }

  async syncUnsyncedMemories(): Promise<{ synced: number; failed: number }> {
    if (!this.client) return { synced: 0, failed: 0 };
    const db = this.store.getAll();

    let synced = 0;
    let failed = 0;

    for (const fact of db.memories) {
      if (fact.syncedToGeniffy || fact.supersededBy) continue;
      const customer = this.store.getCustomer(fact.customerId);
      if (!customer) continue;
      const mem = await this.ensureCustomerSpace(customer);
      if (!mem) {
        failed += 1;
        continue;
      }
      try {
        const source = await mem.memories.add({
          text: fact.text,
          title: `${customer.name} · ${fact.sourceTitle}`,
          externalId: fact.externalId,
          saidAt: fact.createdAt,
          labels: {
            shop: SHOP_GENIFFY_SPACE,
            customer_id: customer.id,
            channel: "whatsapp",
            kind: fact.kind,
          },
          timezone: "+05:30",
        });
        fact.geniffySourceId = source.id;
        fact.syncedToGeniffy = true;
        synced += 1;
      } catch (err) {
        this.captureError(err);
        failed += 1;
      }
    }

    if (synced > 0) {
      this.store.save();
    }
    return { synced, failed };
  }

  /**
   * PS-02 + Rulebook requirement: briefing() with the customer's message before the order is drafted.
   */
  async getCustomerBriefing(
    customer: Customer,
    cue: string
  ): Promise<{
    cueUsed: string;
    summary: string;
    preferences: MemoryFact[];
    openPromises: MemoryFact[];
    lastOrderItems: OrderLineItem[];
    citations: Array<{ quote: string; createdAt: string; sourceTitle: string; geniffySourceId: string | null }>;
  }> {
    const localFacts = this.store.getCustomerMemories(customer.id);
    const lastOrderItems = this.store.getCustomerLastOrderItems(customer.id);
    const cueUsed = `${customer.name}: ${cue || "repeat order and khata status"}`;

    let remoteBriefingText = "";
    const mem = await this.ensureCustomerSpace(customer);
    if (mem) {
      try {
        remoteBriefingText = await mem.briefing({
          cue: cueUsed,
          budgetChars: 1400,
        });
        this.connected = true;
      } catch (err) {
        this.captureError(err);
      }
    }

    const preferences = localFacts.filter((f) => f.kind === "pref" || f.kind === "detail");
    const openPromises = localFacts.filter((f) => f.kind === "plan");

    const parts: string[] = [];
    if (preferences.length > 0) {
      parts.push(preferences.map((p) => p.text).join(" "));
    }
    if (openPromises.length > 0) {
      parts.push(`Open promise/due: ${openPromises[0].text}`);
    }
    if (lastOrderItems.length > 0) {
      const list = lastOrderItems.map((i) => `${i.qty}${i.unit} ${i.name.split(" (")[0]}`).join(", ");
      parts.push(`Last confirmed basket: ${list}.`);
    }

    const summary =
      remoteBriefingText.trim().length > 0
        ? remoteBriefingText.trim()
        : parts.join(" ") || `No prior preferences recorded yet for ${customer.name}.`;

    const citations = localFacts.slice(0, 5).map((f) => ({
      quote: f.quote,
      createdAt: f.createdAt,
      sourceTitle: f.sourceTitle,
      geniffySourceId: f.geniffySourceId,
    }));

    return {
      cueUsed,
      summary,
      preferences,
      openPromises,
      lastOrderItems,
      citations,
    };
  }

  async askKhata(question: string, scope: "customer" | "shop", customerId?: string): Promise<AskKhataResponse> {
    const cleanQ = question.trim();
    if (!cleanQ) {
      return {
        question: cleanQ,
        scope,
        customerId,
        answer: null,
        restraintMessage: "Please enter a question about a customer, order preference, or khata promise.",
        citations: [],
        geniffyUsed: false,
        requestId: null,
      };
    }

    const db = this.store.getAll();

    // 1. If customer-scoped and Geniffy Cloud is live, query the customer's isolated space via mem.ask()
    if (scope === "customer" && customerId) {
      const customer = this.store.getCustomer(customerId);
      if (customer) {
        const mem = await this.ensureCustomerSpace(customer);
        if (mem) {
          try {
            const ans = await mem.ask(cleanQ);
            this.connected = true;
            if (ans.answer) {
              return {
                question: cleanQ,
                scope,
                customerId,
                answer: ans.answer,
                restraintMessage: null,
                citations: ans.memories.map((m) => ({
                  customerName: customer.name,
                  customerId: customer.id,
                  quote: m.quote ?? m.text,
                  text: m.text,
                  createdAt: m.said_at ?? m.learned_at ?? new Date().toISOString(),
                  sourceTitle: m.source?.title ?? "Geniffy Memory",
                  geniffySourceId: m.source?.id ?? null,
                })),
                geniffyUsed: true,
                requestId: this.lastRequestId,
              };
            }
          } catch (err) {
            this.captureError(err);
          }
        }
      }
    }

    // 2. Deterministic keyword recall across stored Khata memories & ledger with strict restraint
    const STOP_WORDS = new Set([
      "what", "who", "when", "where", "which", "does", "have", "about", "with", "the", "for", "and",
      "koto", "achhe", "is", "are", "was", "buy", "buys", "take", "takes", "order", "orders",
      "prefer", "prefers", "usually", "always", "this", "that", "their", "from", "into",
      "brand", "kind", "type", "item", "items",
    ]);

    const tokens = cleanQ
      .toLowerCase()
      .replace(/[^a-z0-9\u0980-\u09FF\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

    const candidateCustomers =
      scope === "customer" && customerId
        ? db.customers.filter((c) => c.id === customerId)
        : db.customers;

    const scoredMatches: Array<{
      score: number;
      customer: Customer;
      fact: MemoryFact;
    }> = [];

    for (const cust of candidateCustomers) {
      const nameTokens = new Set(cust.name.toLowerCase().split(/\s+/));
      const topicTokens = tokens.filter((t) => !nameTokens.has(t));
      const effectiveTokens = topicTokens.length > 0 ? topicTokens : tokens;

      const facts = this.store.getCustomerMemories(cust.id);
      for (const fact of facts) {
        const hay = `${fact.text} ${fact.quote} ${fact.kind}`.toLowerCase();
        let score = 0;
        let matchedCount = 0;
        for (const tok of effectiveTokens) {
          if (hay.includes(tok)) {
            score += 1;
            matchedCount += 1;
          }
        }
        const hasIntentWord =
          (/promis|sunday|pay|debo|settle|due|baki/i.test(cleanQ) && fact.kind === "plan") ||
          (/brand|oil|tel|prefer|delivery|time|loose|pick/i.test(cleanQ) && fact.kind === "pref");

        if (hasIntentWord && matchedCount >= 1) {
          score += 1.5;
        }

        const minRequired = effectiveTokens.length >= 2 ? Math.min(2, effectiveTokens.length) : 1;
        if (matchedCount >= minRequired && score >= minRequired) {
          scoredMatches.push({ score, customer: cust, fact });
        }
      }
    }

    scoredMatches.sort((a, b) => b.score - a.score);

    if (/baki|due|balance|owe|koto|hisab/i.test(cleanQ)) {
      const relevantBalances = candidateCustomers.filter((c) => {
        if (scope === "customer") return true;
        const firstName = c.name.toLowerCase().split(" ")[0];
        return cleanQ.toLowerCase().includes(firstName) || c.currentBalance > 0;
      });

      if (
        relevantBalances.length > 0 &&
        (scope === "customer" ||
          /all|who|sab|kader|total/i.test(cleanQ) ||
          relevantBalances.some((c) => cleanQ.toLowerCase().includes(c.name.toLowerCase().split(" ")[0])))
      ) {
        const lines = relevantBalances
          .filter((c) => scope === "customer" || c.currentBalance > 0)
          .map((c) => `${c.name}: ₹${c.currentBalance.toLocaleString("en-IN")} pending baki`);
        if (lines.length > 0) {
          return {
            question: cleanQ,
            scope,
            customerId,
            answer: lines.join(" · "),
            restraintMessage: null,
            citations: scoredMatches.slice(0, 3).map((m) => ({
              customerName: m.customer.name,
              customerId: m.customer.id,
              quote: m.fact.quote,
              text: m.fact.text,
              createdAt: m.fact.createdAt,
              sourceTitle: m.fact.sourceTitle,
              geniffySourceId: m.fact.geniffySourceId,
            })),
            geniffyUsed: Boolean(this.client && this.connected),
            requestId: this.lastRequestId,
          };
        }
      }
    }

    if (scoredMatches.length === 0) {
      return {
        question: cleanQ,
        scope,
        customerId,
        answer: null,
        restraintMessage:
          "Nothing stored in Khata memory about this yet. Parar Khata never guesses customer orders, brands, or baki promises.",
        citations: [],
        geniffyUsed: Boolean(this.client && this.connected),
        requestId: this.lastRequestId,
      };
    }

    const top = scoredMatches.slice(0, 3);
    const answerText = top.map((m) => `${m.customer.name}: ${m.fact.text}`).join(" ");
    return {
      question: cleanQ,
      scope,
      customerId,
      answer: answerText,
      restraintMessage: null,
      citations: top.map((m) => ({
        customerName: m.customer.name,
        customerId: m.customer.id,
        quote: m.fact.quote,
        text: m.fact.text,
        createdAt: m.fact.createdAt,
        sourceTitle: m.fact.sourceTitle,
        geniffySourceId: m.fact.geniffySourceId,
      })),
      geniffyUsed: Boolean(this.client && this.connected),
      requestId: this.lastRequestId,
    };
  }
}
