import React, { useState } from "react";
import { Check, Copy, IndianRupee, Truck } from "lucide-react";
import type { Customer, DeliveryTask, MemoryFact } from "../../../shared/types.js";

function buildReminderText(customer: Customer, lang: "en" | "bn", promiseText?: string): string {
  const amt = customer.currentBalance.toLocaleString("en-IN");
  if (lang === "bn") {
    return `নমস্কার ${customer.name}, আর. কে. সাহা এন্ড সন্স মুদিখানা (বালিগঞ্জ) থেকে বলছি। আপনার খাতায় বর্তমানে ₹${amt} বাকি আছে।${
      promiseText ? ` (${promiseText})` : ""
    } সুবিধামতো UPI বা দোকানে জমা করে দেবেন। ধন্যবাদ!`;
  }
  return `Namaskar ${customer.name}, reminder from R.K. Saha & Sons (Ballygunge). Your current Khata balance due is ₹${amt}.${
    promiseText ? ` Note: ${promiseText}.` : ""
  } You may pay via UPI or at the counter. Thank you!`;
}

export function DailyRunSheet({
  deliveries,
  customers,
  memories,
  onUpdateDelivery,
  onSelectCustomerForJama,
}: {
  deliveries: DeliveryTask[];
  customers: Customer[];
  memories: MemoryFact[];
  onUpdateDelivery: (deliveryId: string, status: DeliveryTask["status"]) => Promise<void>;
  onSelectCustomerForJama: (customerId: string) => void;
}) {
  const [lang, setLang] = useState<"en" | "bn">("bn");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const dueCustomers = customers
    .filter((c) => c.currentBalance > 0)
    .sort((a, b) => b.currentBalance - a.currentBalance);

  async function copyReminder(cust: Customer, promiseText?: string) {
    const text = buildReminderText(cust, lang, promiseText);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(cust.id);
      setTimeout(() => setCopiedId((curr) => (curr === cust.id ? null : curr)), 2200);
    } catch {
      // ignore clipboard restrictions
    }
  }

  return (
    <div className="workspace-body">
      {/* Section 1: Today's Deliveries */}
      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 8,
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <strong style={{ fontSize: 13.5, display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Truck size={15} color="var(--khata-red)" /> Today’s Deliveries to Dispatch ({deliveries.length})
          </strong>
          <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
            Delivery windows recalled from Geniffy customer rules
          </span>
        </div>

        <div className="slip-card">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Customer &amp; Para</th>
                <th>Order Items</th>
                <th>Memory Window</th>
                <th className="num">Bill</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {deliveries.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: "center", padding: 18, color: "var(--ink-muted)" }}>
                    No deliveries queued for today yet.
                  </td>
                </tr>
              ) : (
                deliveries.map((task) => (
                  <tr key={task.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{task.customerName}</div>
                      <div style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>{task.para}</div>
                    </td>
                    <td>{task.itemsSummary}</td>
                    <td style={{ fontSize: 12, color: "var(--jama-text)", fontWeight: 500 }}>
                      {task.deliveryWindow}
                    </td>
                    <td className="num mono">
                      ₹{task.orderTotal.toLocaleString("en-IN")}
                      {task.dueAdded > 0 && (
                        <div style={{ fontSize: 10.5, color: "var(--baki-text)" }}>
                          +₹{task.dueAdded} baki
                        </div>
                      )}
                    </td>
                    <td>
                      <select
                        className="input-box"
                        style={{ padding: "4px 6px", fontSize: 12, width: 118 }}
                        disabled={busyId === task.id}
                        value={task.status}
                        onChange={async (e) => {
                          setBusyId(task.id);
                          try {
                            await onUpdateDelivery(task.id, e.target.value as DeliveryTask["status"]);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                      >
                        <option value="pending">Pending Pack</option>
                        <option value="dispatched">Out for Delivery</option>
                        <option value="delivered">Delivered</option>
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: Daily Payments to Collect + Reminder Drafts */}
      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 8,
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <strong style={{ fontSize: 13.5, display: "inline-flex", alignItems: "center", gap: 6 }}>
            <IndianRupee size={15} color="var(--baki-text)" /> Payments to Collect Today ({dueCustomers.length})
          </strong>
          <div className="mode-selector">
            <button
              type="button"
              className={`mode-btn ${lang === "bn" ? "active" : ""}`}
              onClick={() => setLang("bn")}
            >
              বাংলা Reminder
            </button>
            <button
              type="button"
              className={`mode-btn ${lang === "en" ? "active" : ""}`}
              onClick={() => setLang("en")}
            >
              English Reminder
            </button>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {dueCustomers.map((cust) => {
            const promiseFact = memories.find((m) => m.customerId === cust.id && m.kind === "plan");
            const draftMsg = buildReminderText(cust, lang, promiseFact?.text);
            return (
              <div
                key={cust.id}
                style={{
                  border: "1px solid var(--border-sand)",
                  borderRadius: 10,
                  padding: "12px 14px",
                  background: "var(--bg-paper)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                  <div>
                    <strong style={{ fontSize: 14 }}>{cust.name}</strong>{" "}
                    <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>· {cust.para}</span>
                    {promiseFact && (
                      <div style={{ fontSize: 12, color: "var(--amber-text)", marginTop: 2 }}>
                        Memory note: {promiseFact.text}
                      </div>
                    )}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="mono" style={{ fontWeight: 700, fontSize: 16, color: "var(--baki-text)" }}>
                      ₹{cust.currentBalance.toLocaleString("en-IN")}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => copyReminder(cust, promiseFact?.text)}
                    >
                      {copiedId === cust.id ? <Check size={12} /> : <Copy size={12} />}
                      {copiedId === cust.id ? "Copied" : "Copy Draft"}
                    </button>
                    <button
                      type="button"
                      className="btn btn-jama btn-sm"
                      onClick={() => onSelectCustomerForJama(cust.id)}
                    >
                      Collect Jama
                    </button>
                  </div>
                </div>
                <div
                  style={{
                    fontSize: 12.5,
                    background: "var(--bg-canvas)",
                    border: "1px solid var(--border-sand)",
                    borderRadius: 6,
                    padding: "8px 10px",
                    color: "var(--ink-secondary)",
                  }}
                >
                  {draftMsg}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
