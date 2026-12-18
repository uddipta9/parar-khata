import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import type { DeliveryTask, OrderLineItem, ParsedDraft, PaymentMode, ShopBootstrapData } from "../../shared/types.js";
import { SHOP_CATALOG } from "./catalog.js";
import { GeniffyMemoryService } from "../memory/geniffyService.js";
import { parseWhatsAppMessage } from "./orderParser.js";
import { KhataStore } from "./store.js";

export function createApp(customStorePath?: string) {
  const app = express();
  const store = new KhataStore(customStorePath);
  const geniffy = new GeniffyMemoryService(store);

  app.use(express.json({ limit: "1mb" }));

  // Healthcheck
  app.get("/api/health", async (_req, res, next) => {
    try {
      const status = await geniffy.getStatus(false);
      res.json({ ok: true, geniffy: status });
    } catch (err) {
      next(err);
    }
  });

  // Full shop bootstrap
  app.get("/api/bootstrap", async (_req, res, next) => {
    try {
      const db = store.getAll();
      const status = await geniffy.getStatus(false);
      const payload: ShopBootstrapData = {
        shop: db.shop,
        customers: db.customers,
        catalog: SHOP_CATALOG,
        messages: db.messages,
        ledger: db.ledger,
        deliveries: db.deliveries,
        memories: db.memories.filter((m) => !m.supersededBy),
        geniffy: status,
      };
      res.json(payload);
    } catch (err) {
      next(err);
    }
  });

  // Configure runtime Geniffy API key (in memory only for current session; never written to git)
  app.post("/api/geniffy/config", async (req, res, next) => {
    try {
      const { apiKey, region } = req.body as { apiKey?: string; region?: string };
      if (typeof apiKey !== "string") {
        res.status(400).json({ error: "apiKey must be a string" });
        return;
      }
      geniffy.reconfigure(apiKey, region);
      const status = await geniffy.getStatus(true);
      res.json({ status });
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/geniffy/sync", async (_req, res, next) => {
    try {
      const result = await geniffy.syncUnsyncedMemories();
      const status = await geniffy.getStatus(true);
      res.json({ ...result, status });
    } catch (err) {
      next(err);
    }
  });

  // Create customer
  app.post("/api/customers", async (req, res, next) => {
    try {
      const { name, phone, para, notes } = req.body as {
        name?: string;
        phone?: string;
        para?: string;
        notes?: string;
      };
      if (!name || name.trim().length < 2) {
        res.status(400).json({ error: "Customer name must be at least 2 characters." });
        return;
      }
      const customer = store.addCustomer({
        name: name.trim(),
        phone: (phone ?? "").trim() || "+91 98300 00000",
        para: (para ?? "").trim() || "Ballygunge",
        notes: notes?.trim(),
      });

      if (notes && notes.trim().length > 0) {
        await geniffy.saveFact({
          customer,
          kind: "pref",
          text: `${customer.name} initial shop note: ${notes.trim()}`,
          quote: notes.trim(),
          sourceTitle: "Customer Onboarding Note",
          externalId: `onboard_${customer.id}`,
        });
      }

      res.status(201).json({ customer });
    } catch (err) {
      next(err);
    }
  });

  // Parse incoming WhatsApp / Counter message AND call briefing() before drafting
  app.post("/api/messages/parse", async (req, res, next) => {
    try {
      const { customerId, rawText } = req.body as { customerId?: string; rawText?: string };
      if (!customerId || !rawText || !rawText.trim()) {
        res.status(400).json({ error: "customerId and rawText are required." });
        return;
      }
      const customer = store.getCustomer(customerId);
      if (!customer) {
        res.status(404).json({ error: "Customer not found." });
        return;
      }

      // Mandatory Geniffy step: briefing() with the customer's message before order is drafted
      const briefing = await geniffy.getCustomerBriefing(customer, rawText);
      const lastOrderItems = store.getCustomerLastOrderItems(customer.id);
      const parsed = parseWhatsAppMessage(rawText, lastOrderItems);

      // Merge remembered items when customer asks for "same as last time" / "same as last week" / "ager moto"
      let finalItems: OrderLineItem[] = [];
      if (parsed.isRepeatOrder && briefing.lastOrderItems.length > 0) {
        finalItems = briefing.lastOrderItems.map((prev) => ({
          ...prev,
          note: "Recalled from Geniffy order memory",
        }));
      }

      // Add or merge explicit items (e.g., "plus 2 kg atta")
      for (const explicitItem of parsed.items) {
        const existingIdx = finalItems.findIndex((i) => i.catalogId === explicitItem.catalogId);
        if (existingIdx >= 0 && parsed.isRepeatOrder) {
          const existing = finalItems[existingIdx];
          const nextQty = Number((existing.qty + explicitItem.qty).toFixed(3));
          finalItems[existingIdx] = {
            ...existing,
            qty: nextQty,
            totalPrice: Math.round(nextQty * existing.unitPrice),
            note: `Last order (${existing.qty}${existing.unit}) + ${explicitItem.qty}${explicitItem.unit} added`,
          };
        } else if (existingIdx === -1) {
          finalItems.push(explicitItem);
        }
      }

      // Attach preference badges to matched items when relevant
      finalItems = finalItems.map((item) => {
        if (item.catalogId.includes("oil") && briefing.preferences.some((p) => /loose|fortune|sealed/i.test(p.text))) {
          return { ...item, note: item.note ?? "Memory check: sealed brand only (no loose oil)" };
        }
        return item;
      });

      const estimatedTotal = finalItems.reduce((sum, i) => sum + Math.round(i.totalPrice), 0);
      const draft: ParsedDraft = {
        customerId: customer.id,
        rawText: rawText.trim(),
        items: finalItems,
        unmatchedPhrases: parsed.unmatchedPhrases,
        isRepeatOrder: parsed.isRepeatOrder,
        isBalanceQuery: parsed.isBalanceQuery,
        detectedPaymentAmount: parsed.detectedPaymentAmount,
        detectedPartialRatio: parsed.detectedPartialRatio,
        detectedPaymentMode: parsed.detectedPaymentMode,
        promiseNote: parsed.promiseNote,
        preferenceNotes: parsed.preferenceNotes,
        recalledBriefing: briefing,
        estimatedTotal,
      };

      res.json({ draft });
    } catch (err) {
      next(err);
    }
  });

  // Save incoming message into inbox + save preferences/promises into Geniffy with date
  app.post("/api/messages/ingest", async (req, res, next) => {
    try {
      const { customerId, rawText, channel } = req.body as {
        customerId?: string;
        rawText?: string;
        channel?: "whatsapp" | "counter" | "voice_note";
      };
      if (!customerId || !rawText || !rawText.trim()) {
        res.status(400).json({ error: "customerId and rawText are required." });
        return;
      }
      const customer = store.getCustomer(customerId);
      if (!customer) {
        res.status(404).json({ error: "Customer not found." });
        return;
      }

      const lastOrderItems = store.getCustomerLastOrderItems(customer.id);
      const parsed = parseWhatsAppMessage(rawText, lastOrderItems);

      const intents: Array<"order" | "repeat_order" | "baki" | "payment" | "balance_query" | "preference" | "promise"> = [];
      if (parsed.items.length > 0) intents.push("order");
      if (parsed.isRepeatOrder) intents.push("repeat_order");
      if (parsed.detectedPaymentMode === "baki" || parsed.detectedPaymentMode === "partial") intents.push("baki");
      if (parsed.detectedPaymentAmount || parsed.detectedPartialRatio) intents.push("payment");
      if (parsed.isBalanceQuery) intents.push("balance_query");
      if (parsed.preferenceNotes.length > 0) intents.push("preference");
      if (parsed.promiseNote) intents.push("promise");

      const nowIso = new Date().toISOString();
      const msg = store.addInboxMessage({
        customerId: customer.id,
        receivedAt: nowIso,
        channel: channel ?? "whatsapp",
        rawText: rawText.trim(),
        status: "new",
        detectedIntents: intents,
        geniffySourceId: null,
      });

      const savedFacts = [];
      const tsLabel = new Date(nowIso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

      for (let i = 0; i < parsed.preferenceNotes.length; i += 1) {
        const pref = parsed.preferenceNotes[i];
        const fact = await geniffy.saveFact({
          customer,
          kind: "pref",
          text: `[${tsLabel}] ${customer.name}: ${pref}`,
          quote: rawText.trim(),
          sourceTitle: `WhatsApp Msg · ${tsLabel}`,
          externalId: `${msg.id}_pref_${i}`,
          saidAt: nowIso,
          labels: { msg_id: msg.id },
        });
        savedFacts.push(fact);
      }

      if (parsed.promiseNote) {
        const fact = await geniffy.saveFact({
          customer,
          kind: "plan",
          text: `[${tsLabel}] ${customer.name} — ${parsed.promiseNote}`,
          quote: rawText.trim(),
          sourceTitle: `WhatsApp Promise · ${tsLabel}`,
          externalId: `${msg.id}_promise`,
          saidAt: nowIso,
          labels: { msg_id: msg.id },
        });
        savedFacts.push(fact);
      }

      if (savedFacts[0]?.geniffySourceId) {
        store.markMessageStatus(msg.id, "new", savedFacts[0].geniffySourceId);
      }

      res.status(201).json({ message: msg, savedFacts });
    } catch (err) {
      next(err);
    }
  });

  // Confirm order into Khata ledger (supports full baki, cash, upi, or partial/half payment) & persist to Geniffy
  app.post("/api/orders/confirm", async (req, res, next) => {
    try {
      const { customerId, items, paymentMode, paidNow, sourceMessageId, rawText, promiseNote, preferenceNotes } = req.body as {
        customerId?: string;
        items?: OrderLineItem[];
        paymentMode?: PaymentMode;
        paidNow?: number;
        sourceMessageId?: string;
        rawText?: string;
        promiseNote?: string | null;
        preferenceNotes?: string[];
      };

      if (!customerId || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: "customerId and at least one order item are required." });
        return;
      }
      const customer = store.getCustomer(customerId);
      if (!customer) {
        res.status(404).json({ error: "Customer not found." });
        return;
      }

      const mode: PaymentMode =
        paymentMode === "cash" || paymentMode === "upi" || paymentMode === "partial" ? paymentMode : "baki";
      const cleanItems: OrderLineItem[] = items
        .filter((i) => i && i.name && Number(i.qty) > 0 && Number(i.unitPrice) >= 0)
        .map((i) => ({
          catalogId: i.catalogId,
          name: i.name,
          qty: Number(i.qty),
          unit: i.unit || "unit",
          unitPrice: Number(i.unitPrice),
          totalPrice: Math.round(Number(i.qty) * Number(i.unitPrice)),
          note: i.note,
        }));

      if (cleanItems.length === 0) {
        res.status(400).json({ error: "All order items had invalid quantities." });
        return;
      }

      const total = cleanItems.reduce((s, i) => s + i.totalPrice, 0);
      const effectivePaid =
        mode === "cash" || mode === "upi"
          ? total
          : mode === "partial"
            ? Math.max(0, Math.min(total, Math.round(Number(paidNow ?? Math.round(total / 2)))))
            : 0;
      const dueAdded = total - effectivePaid;

      const itemSummary = cleanItems.map((i) => `${i.qty}${i.unit} ${i.name}`).join(", ");
      const nowIso = new Date().toISOString();
      const tsLabel = new Date(nowIso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

      // Save dated order memory to Geniffy shop space
      const orderFact = await geniffy.saveFact({
        customer,
        kind: "order",
        text: `[${tsLabel}] ${customer.name} ordered ${itemSummary} (Bill ₹${total}, Paid ₹${effectivePaid}, Added Baki ₹${dueAdded}, Mode: ${mode.toUpperCase()}).${
          promiseNote ? ` ${promiseNote}.` : ""
        }`,
        quote: rawText?.trim() || itemSummary,
        sourceTitle: `Confirmed Order · ${tsLabel}`,
        externalId: `order_${Date.now().toString(36)}`,
        saidAt: nowIso,
        labels: { payment_mode: mode },
      });

      const extraFacts = [];
      if (Array.isArray(preferenceNotes)) {
        for (let i = 0; i < preferenceNotes.length; i += 1) {
          const pref = preferenceNotes[i]?.trim();
          if (!pref) continue;
          const alreadyExists = store
            .getCustomerMemories(customer.id)
            .some((m) => m.text.toLowerCase().includes(pref.toLowerCase()));
          if (!alreadyExists) {
            extraFacts.push(
              await geniffy.saveFact({
                customer,
                kind: "pref",
                text: `[${tsLabel}] ${customer.name}: ${pref}`,
                quote: rawText?.trim() || pref,
                sourceTitle: `Customer Rule · ${tsLabel}`,
                externalId: `pref_${Date.now().toString(36)}_${i}`,
                saidAt: nowIso,
              })
            );
          }
        }
      }

      if (promiseNote && promiseNote.trim()) {
        const alreadyExists = store
          .getCustomerMemories(customer.id)
          .some((m) => m.text.toLowerCase().includes(promiseNote.trim().toLowerCase()));
        if (!alreadyExists) {
          extraFacts.push(
            await geniffy.saveFact({
              customer,
              kind: "plan",
              text: `[${tsLabel}] ${customer.name} — ${promiseNote.trim()}`,
              quote: rawText?.trim() || promiseNote.trim(),
              sourceTitle: `Payment Promise · ${tsLabel}`,
              externalId: `promise_${Date.now().toString(36)}`,
              saidAt: nowIso,
            })
          );
        }
      }

      const { ledgerEntry, delivery } = store.recordOrder({
        customerId: customer.id,
        items: cleanItems,
        paymentMode: mode,
        paidNow: effectivePaid,
        sourceMessageId,
        geniffySourceId: orderFact.geniffySourceId,
        promiseNote: promiseNote ?? null,
      });

      const updatedCustomer = store.getCustomer(customer.id)!;

      // Call correct() when order changes pending due
      if (dueAdded > 0) {
        await geniffy.updateActiveBalanceMemory(
          updatedCustomer,
          `new order on ${tsLabel} (Bill ₹${total}, Paid ₹${effectivePaid})`
        );
      }

      res.status(201).json({
        ledgerEntry,
        delivery,
        customer: store.getCustomer(customer.id),
        savedFacts: [orderFact, ...extraFacts],
      });
    } catch (err) {
      next(err);
    }
  });

  // Update delivery status in Daily Run Sheet
  app.patch("/api/deliveries/:id/status", async (req, res, next) => {
    try {
      const { id } = req.params;
      const { status } = req.body as { status?: DeliveryTask["status"] };
      if (status !== "pending" && status !== "dispatched" && status !== "delivered") {
        res.status(400).json({ error: "Invalid delivery status." });
        return;
      }
      const updated = store.toggleDeliveryStatus(id, status);
      if (!updated) {
        res.status(404).json({ error: "Delivery task not found." });
        return;
      }
      res.json({ delivery: updated });
    } catch (err) {
      next(err);
    }
  });

  // Record Jama / payment settlement & call correct() on active due memory
  app.post("/api/payments/record", async (req, res, next) => {
    try {
      const { customerId, amount, paymentMode, note, sourceMessageId } = req.body as {
        customerId?: string;
        amount?: number;
        paymentMode?: "cash" | "upi";
        note?: string;
        sourceMessageId?: string;
      };
      if (!customerId || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
        res.status(400).json({ error: "customerId and positive amount are required." });
        return;
      }
      const customer = store.getCustomer(customerId);
      if (!customer) {
        res.status(404).json({ error: "Customer not found." });
        return;
      }

      const mode = paymentMode === "upi" ? "upi" : "cash";
      const cleanAmt = Math.round(Number(amount));
      const nowIso = new Date().toISOString();
      const tsLabel = new Date(nowIso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

      const paymentFact = await geniffy.saveFact({
        customer,
        kind: "payment",
        text: `[${tsLabel}] ${customer.name} paid ₹${cleanAmt} via ${mode.toUpperCase()} towards khata.${note ? ` Note: ${note}` : ""}`,
        quote: note?.trim() || `Paid ₹${cleanAmt} (${mode.toUpperCase()})`,
        sourceTitle: `Khata Jama · ${tsLabel}`,
        externalId: `jama_${Date.now().toString(36)}`,
        saidAt: nowIso,
      });

      const ledgerEntry = store.recordPayment({
        customerId: customer.id,
        amount: cleanAmt,
        paymentMode: mode,
        note,
        sourceMessageId,
        geniffySourceId: paymentFact.geniffySourceId,
      });

      const updatedCustomer = store.getCustomer(customer.id)!;
      // PS-02 requirement: correct() when a payment arrives
      await geniffy.updateActiveBalanceMemory(
        updatedCustomer,
        `₹${cleanAmt} ${mode.toUpperCase()} payment on ${tsLabel}`
      );

      res.status(201).json({
        ledgerEntry,
        customer: store.getCustomer(customer.id),
        savedFact: paymentFact,
      });
    } catch (err) {
      next(err);
    }
  });

  // Add manual preference / shopkeeper rule to Geniffy memory
  app.post("/api/memories/add", async (req, res, next) => {
    try {
      const { customerId, kind, text } = req.body as {
        customerId?: string;
        kind?: "pref" | "plan" | "detail";
        text?: string;
      };
      if (!customerId || !text || !text.trim()) {
        res.status(400).json({ error: "customerId and text are required." });
        return;
      }
      const customer = store.getCustomer(customerId);
      if (!customer) {
        res.status(404).json({ error: "Customer not found." });
        return;
      }

      const nowIso = new Date().toISOString();
      const tsLabel = new Date(nowIso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
      const fact = await geniffy.saveFact({
        customer,
        kind: kind === "plan" || kind === "detail" ? kind : "pref",
        text: `[${tsLabel}] ${text.trim()}`,
        quote: text.trim(),
        sourceTitle: `Shopkeeper Counter Note · ${tsLabel}`,
        externalId: `note_${Date.now().toString(36)}`,
        saidAt: nowIso,
      });
      res.status(201).json({ fact });
    } catch (err) {
      next(err);
    }
  });

  // Correct an existing memory fact without silent overwrite
  app.post("/api/memories/correct", async (req, res, next) => {
    try {
      const { customerId, factId, newText } = req.body as {
        customerId?: string;
        factId?: string;
        newText?: string;
      };
      if (!customerId || !factId || !newText || !newText.trim()) {
        res.status(400).json({ error: "customerId, factId, and newText are required." });
        return;
      }
      const customer = store.getCustomer(customerId);
      if (!customer) {
        res.status(404).json({ error: "Customer not found." });
        return;
      }

      const corrected = await geniffy.correctFact(customer, factId, newText.trim());
      if (!corrected) {
        res.status(404).json({ error: "Memory fact not found." });
        return;
      }
      res.json({ fact: corrected });
    } catch (err) {
      next(err);
    }
  });

  // Forget Me / Erase a customer's isolated Geniffy space (Rulebook Bonus feature)
  app.post("/api/memories/forget", async (req, res, next) => {
    try {
      const { customerId } = req.body as { customerId?: string };
      if (!customerId) {
        res.status(400).json({ error: "customerId is required." });
        return;
      }
      const customer = store.getCustomer(customerId);
      if (!customer) {
        res.status(404).json({ error: "Customer not found." });
        return;
      }
      const result = await geniffy.forgetCustomerMemory(customer);
      res.json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  // Ask Khata (Customer or Shop-wide memory recall with strict restraint)
  app.post("/api/ask", async (req, res, next) => {
    try {
      const { question, scope, customerId } = req.body as {
        question?: string;
        scope?: "customer" | "shop";
        customerId?: string;
      };
      const result = await geniffy.askKhata(question ?? "", scope === "customer" ? "customer" : "shop", customerId);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Reset demo data cleanly
  app.post("/api/demo/reset", async (_req, res, next) => {
    try {
      const db = store.resetToSeed();
      res.json({ ok: true, customers: db.customers.length });
    } catch (err) {
      next(err);
    }
  });

  // Serve built client in production
  const clientDist = path.resolve(process.cwd(), "dist", "client");
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get("/{*splat}", (req, res, next) => {
      if (req.path.startsWith("/api/")) {
        next();
        return;
      }
      res.sendFile(path.join(clientDist, "index.html"));
    });
  }

  // Centralized error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : "Internal server error";
    console.error("[Parar Khata API Error]", err);
    res.status(500).json({ error: message });
  });

  return app;
}

const isMainModule =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(import.meta.filename ?? "");

if (isMainModule) {
  const port = Number(process.env.PORT) || 3001;
  const app = createApp();
  app.listen(port, () => {
    console.log(`Parar Khata API running on http://localhost:${port}`);
  });
}
