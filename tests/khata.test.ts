import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import { createApp } from "../src/server/index.js";
import { parseWhatsAppMessage } from "../src/server/orderParser.js";
import { customerSpaceName, KhataStore } from "../src/server/store.js";

const tempFiles: string[] = [];

function makeTempStorePath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "parar-khata-test-"));
  const file = path.join(dir, "khata-store.json");
  tempFiles.push(dir);
  return file;
}

afterEach(() => {
  while (tempFiles.length > 0) {
    const dir = tempFiles.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("WhatsApp Banglish/Bengali Order Parser", () => {
  it("parses items, quantities, baki intent, preferences, and payment promise", () => {
    const parsed = parseWhatsAppMessage(
      "Dada 2kg miniket chal, 1L fortune kachi ghani, ar 500g musur dal. Loose oil pathaben na, delivery after 7pm. Baki likhe rekho, Sunday debo."
    );

    assert.equal(parsed.items.length, 3);
    assert.equal(parsed.items[0].catalogId, "miniket-chal");
    assert.equal(parsed.items[0].qty, 2);
    assert.equal(parsed.items[1].catalogId, "fortune-mustard-oil");
    assert.equal(parsed.items[1].qty, 1);
    assert.equal(parsed.items[2].catalogId, "musur-dal");
    assert.equal(parsed.items[2].qty, 0.5);
    assert.equal(parsed.detectedPaymentMode, "baki");
    assert.ok(parsed.promiseNote?.toLowerCase().includes("sunday"));
    assert.ok(parsed.preferenceNotes.length >= 2);
  });

  it("parses Bengali Unicode digits and items", () => {
    const parsed = parseWhatsAppMessage("২ কেজি মিনিকেট চাল আর ১ লিটার সরষের তেল পাঠাও, বাকি রইল");
    assert.equal(parsed.items.length, 2);
    assert.equal(parsed.items[0].qty, 2);
    assert.equal(parsed.items[1].qty, 1);
    assert.equal(parsed.detectedPaymentMode, "baki");
  });

  it("understands 'same as last week, plus 2 kg atta'", () => {
    const parsed = parseWhatsAppMessage("same as last week, plus 2 kg atta");
    assert.equal(parsed.isRepeatOrder, true);
    assert.equal(parsed.items.length, 1);
    assert.equal(parsed.items[0].catalogId, "aashirvaad-atta");
    assert.equal(parsed.items[0].qty, 2);
  });

  it("detects half payment and standalone UPI jama", () => {
    const halfOrder = parseWhatsAppMessage("5kg miniket chal, 1L fortune oil. Pay half now.");
    assert.equal(halfOrder.detectedPaymentMode, "partial");
    assert.equal(halfOrder.detectedPartialRatio, 0.5);

    const jama = parseWhatsAppMessage("Dada 450 taka UPI kore diyechhi, khata theke kete niyo.");
    assert.equal(jama.detectedPaymentAmount, 450);
    assert.equal(jama.detectedPaymentMode, "upi");
  });
});

describe("KhataStore Persistence, Partial Pay & Delivery Tasks", () => {
  it("uses one Geniffy space per shop and keeps ₹450 half-pay balance accurate across restarts", () => {
    const storePath = makeTempStorePath();
    const store1 = new KhataStore(storePath);

    const cust = store1.getCustomer("cust_subhashis");
    assert.ok(cust);
    assert.equal(cust.geniffySpace, customerSpaceName("cust_subhashis"));
    assert.equal(cust.currentBalance, 450);

    const { delivery } = store1.recordOrder({
      customerId: "cust_tapas",
      items: [
        {
          catalogId: "miniket-chal",
          name: "Miniket Rice (Burdwan)",
          qty: 5,
          unit: "kg",
          unitPrice: 64,
          totalPrice: 320,
        },
        {
          catalogId: "chini-sugar",
          name: "Refined Sugar (Chini)",
          qty: 2,
          unit: "kg",
          unitPrice: 48,
          totalPrice: 96,
        },
      ],
      paymentMode: "partial",
      paidNow: 208,
    });

    assert.equal(delivery.dueAdded, 208);

    const store2 = new KhataStore(storePath);
    const reloadedTapas = store2.getCustomer("cust_tapas");
    assert.ok(reloadedTapas);
    assert.equal(reloadedTapas.currentBalance, 208);
  });
});

describe("HTTP API End-to-End PS-02 Demo Flow", () => {
  it("handles briefing() on 'same as last time, plus 2 kg atta', partial order, delivery update, payment correct(), and restraint", async () => {
    const storePath = makeTempStorePath();
    const app = createApp(storePath);

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });

    try {
      const addr = server.address();
      assert.ok(addr && typeof addr === "object");
      const base = `http://127.0.0.1:${addr.port}`;

      // 1. Parse Subhashis's "same as last time, plus 2 kg atta" -> recalls ₹900 basket + adds 2kg atta (5+2=7kg!)
      const parseRes = await fetch(`${base}/api/messages/parse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: "cust_subhashis",
          rawText: "Dada same as last time, plus 2 kg atta. Koto baki achhe?",
        }),
      });
      assert.equal(parseRes.status, 200);
      const parsedBody = (await parseRes.json()) as {
        draft: {
          isRepeatOrder: boolean;
          isBalanceQuery: boolean;
          items: Array<{ catalogId: string; qty: number }>;
          recalledBriefing: { cueUsed: string; openPromises: Array<{ text: string }> };
        };
      };
      assert.equal(parsedBody.draft.isRepeatOrder, true);
      assert.equal(parsedBody.draft.isBalanceQuery, true);
      assert.ok(parsedBody.draft.recalledBriefing.cueUsed.includes("Subhashis"));
      const atta = parsedBody.draft.items.find((i) => i.catalogId === "aashirvaad-atta");
      assert.ok(atta);
      assert.equal(atta.qty, 7); // 5kg from last week + 2kg added!

      // 2. Confirm a partial (half-paid) order for Tapas -> ₹900 order, ₹450 paid, ₹450 due flagged
      const confirmRes = await fetch(`${base}/api/orders/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: "cust_tapas",
          paymentMode: "partial",
          paidNow: 450,
          items: [
            {
              catalogId: "miniket-chal",
              name: "Miniket Rice (Burdwan)",
              qty: 5,
              unit: "kg",
              unitPrice: 64,
              totalPrice: 320,
            },
            {
              catalogId: "aashirvaad-atta",
              name: "Aashirvaad Whole Wheat Atta",
              qty: 12,
              unit: "kg",
              unitPrice: 48,
              totalPrice: 576,
            },
          ],
        }),
      });
      assert.equal(confirmRes.status, 201);
      const confirmBody = (await confirmRes.json()) as {
        customer: { currentBalance: number };
        delivery: { id: string; status: string };
      };
      assert.equal(confirmBody.customer.currentBalance, 446);
      assert.equal(confirmBody.delivery.status, "pending");

      // 3. Update delivery status on Daily Run Sheet
      const delRes = await fetch(`${base}/api/deliveries/${confirmBody.delivery.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "delivered" }),
      });
      assert.equal(delRes.status, 200);

      // 4. Record payment -> clears balance & updates Geniffy memory via correct()
      const payRes = await fetch(`${base}/api/payments/record`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: "cust_tapas",
          amount: 446,
          paymentMode: "upi",
          note: "Settled remaining balance",
        }),
      });
      assert.equal(payRes.status, 201);
      const payBody = (await payRes.json()) as { customer: { currentBalance: number } };
      assert.equal(payBody.customer.currentBalance, 0);

      // 5. Verify Restraint: asking about unrecorded Basmati returns answer: null
      const askRes = await fetch(`${base}/api/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: "customer",
          customerId: "cust_subhashis",
          question: "Does Subhashis buy Basmati rice?",
        }),
      });
      assert.equal(askRes.status, 200);
      const askBody = (await askRes.json()) as { answer: string | null; restraintMessage: string | null };
      assert.equal(askBody.answer, null);
      assert.ok(askBody.restraintMessage);
    } finally {
      await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    }
  });
});
