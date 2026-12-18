import React, { useState } from "react";
import type { Customer, GeniffyStatus } from "../../../shared/types.js";

export function AddCustomerModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (input: { name: string; phone: string; para: string; notes: string }) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+91 ");
  const [para, setPara] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError("Please enter the customer's name.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate({ name: name.trim(), phone: phone.trim(), para: para.trim(), notes: notes.trim() });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add customer");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-title">Open New Khata Account</h3>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="form-row">
            <label className="form-label">Customer Name *</label>
            <input
              className="input-box"
              placeholder="e.g., Debashis Roy"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <div className="form-row">
            <label className="form-label">WhatsApp / Phone</label>
            <input
              className="input-box"
              placeholder="+91 98300 12345"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="form-row">
            <label className="form-label">Para / Lane / Flat</label>
            <input
              className="input-box"
              placeholder="e.g., Ballygunge Terrace, 2nd Floor"
              value={para}
              onChange={(e) => setPara(e.target.value)}
            />
          </div>
          <div className="form-row">
            <label className="form-label">Initial Shopkeeper Memory Note (saved to Geniffy)</label>
            <input
              className="input-box"
              placeholder="e.g., Takes sealed Fortune oil only; settles on 1st"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          {error && <div style={{ color: "var(--baki-text)", fontSize: 12 }}>{error}</div>}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "Opening..." : "Create Khata"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function RecordJamaModal({
  customer,
  onClose,
  onSave,
}: {
  customer: Customer;
  onClose: () => void;
  onSave: (input: { amount: number; paymentMode: "cash" | "upi"; note: string }) => Promise<void>;
}) {
  const [amount, setAmount] = useState(customer.currentBalance > 0 ? String(customer.currentBalance) : "");
  const [paymentMode, setPaymentMode] = useState<"upi" | "cash">("upi");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError("Enter a valid amount in ₹.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSave({ amount: num, paymentMode, note: note.trim() });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record payment");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-title">Record Jama — {customer.name}</h3>
        <div style={{ fontSize: 13, color: "var(--ink-secondary)" }}>
          Current Pending Baki: <strong className="mono">₹{customer.currentBalance.toLocaleString("en-IN")}</strong>
        </div>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="form-row">
            <label className="form-label">Amount Received (₹) *</label>
            <input
              type="number"
              min={1}
              className="input-box mono"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
            />
          </div>
          <div className="form-row">
            <label className="form-label">Payment Mode</label>
            <div className="mode-selector">
              <button
                type="button"
                className={`mode-btn ${paymentMode === "upi" ? "active paid" : ""}`}
                onClick={() => setPaymentMode("upi")}
              >
                UPI / GPay / PhonePe
              </button>
              <button
                type="button"
                className={`mode-btn ${paymentMode === "cash" ? "active paid" : ""}`}
                onClick={() => setPaymentMode("cash")}
              >
                Cash at Counter
              </button>
            </div>
          </div>
          <div className="form-row">
            <label className="form-label">Note (optional)</label>
            <input
              className="input-box"
              placeholder="e.g., Sunday settlement via Raju"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
          {error && <div style={{ color: "var(--baki-text)", fontSize: 12 }}>{error}</div>}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-jama" disabled={submitting}>
              {submitting ? "Saving..." : "Save Jama Entry"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function GeniffyConfigModal({
  status,
  unsyncedCount,
  onClose,
  onConfigure,
  onSyncAll,
  onResetDemo,
}: {
  status: GeniffyStatus;
  unsyncedCount: number;
  onClose: () => void;
  onConfigure: (apiKey: string, region: string) => Promise<void>;
  onSyncAll: () => Promise<void>;
  onResetDemo: () => Promise<void>;
}) {
  const [apiKey, setApiKey] = useState("");
  const [region, setRegion] = useState(status.region || "in");
  const [busy, setBusy] = useState(false);

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await onConfigure(apiKey, region);
      setApiKey("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-title">Geniffy Memory Connection</h3>
        <div
          style={{
            padding: "10px 12px",
            borderRadius: 8,
            background: status.connected ? "var(--jama-bg)" : "var(--amber-bg)",
            border: `1px solid ${status.connected ? "var(--jama-border)" : "var(--amber-border)"}`,
            fontSize: 12.5,
          }}
        >
          <strong>Status:</strong> {status.message}
          {status.accountName && (
            <div style={{ marginTop: 4 }}>
              <strong>Account:</strong> {status.accountName}
            </div>
          )}
          {status.lastRequestId && (
            <div className="mono" style={{ marginTop: 4, fontSize: 11 }}>
              Last X-Request-ID: {status.lastRequestId}
            </div>
          )}
        </div>

        <form onSubmit={handleConnect} style={{ display: "flex", flexDirection: "column", gap: 9 }}>
          <div className="form-row">
            <label className="form-label">Runtime GENIFFY_API_KEY (or set in .env)</label>
            <input
              type="password"
              className="input-box mono"
              placeholder="Paste key to connect live Geniffy Cloud"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </div>
          <div className="form-row">
            <label className="form-label">Geniffy Region</label>
            <select className="input-box" value={region} onChange={(e) => setRegion(e.target.value)}>
              <option value="in">India / Global (api.geniffy.com)</option>
              <option value="eu">Europe (eu.api.geniffy.com)</option>
            </select>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !apiKey.trim()}>
              {busy ? "Connecting..." : "Connect Key"}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy || !status.connected || unsyncedCount === 0}
              onClick={async () => {
                setBusy(true);
                try {
                  await onSyncAll();
                } finally {
                  setBusy(false);
                }
              }}
            >
              Sync {unsyncedCount} Pending Notes to Geniffy
            </button>
          </div>
        </form>

        <div
          style={{
            borderTop: "1px solid var(--border-sand)",
            paddingTop: 10,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onResetDemo();
                onClose();
              } finally {
                setBusy(false);
              }
            }}
          >
            Reset Demo Khata Data
          </button>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
