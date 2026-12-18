import React, { useRef, useState } from "react";
import { AlertTriangle, BookMarked, Check, MessageSquare, Mic, MicOff, Plus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import type {
  CatalogItem,
  Customer,
  InboxMessage,
  OrderLineItem,
  ParsedDraft,
  PaymentMode,
} from "../../../shared/types.js";

function formatShortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const QUICK_MESSAGE_PRESETS = [
  {
    label: "Same as last week + 2kg atta",
    text: "Dada same as last week, plus 2 kg atta. Koto baki achhe?",
  },
  {
    label: "New Order & Pay Half (₹450)",
    text: "5kg miniket chal, 1L fortune bottle, 1kg musur dal, 5kg atta, 1kg aloo, 1 pkt salt. Pay half now, baki Sunday debo.",
  },
  {
    label: "UPI Jama Msg",
    text: "Dada 450 taka UPI kore diyechhi, khata theke kete niyo.",
  },
];

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function OrderWorkspace({
  customer,
  catalog,
  pendingMessages,
  onIngestAndParse,
  onParseExistingMessage,
  onConfirmOrder,
  onRecordPayment,
  onStepCompleted,
}: {
  customer: Customer;
  catalog: CatalogItem[];
  pendingMessages: InboxMessage[];
  onIngestAndParse: (rawText: string) => Promise<{ messageId: string; draft: ParsedDraft }>;
  onParseExistingMessage: (msg: InboxMessage) => Promise<ParsedDraft>;
  onConfirmOrder: (payload: {
    items: OrderLineItem[];
    paymentMode: PaymentMode;
    paidNow?: number;
    sourceMessageId?: string;
    rawText?: string;
    promiseNote?: string | null;
    preferenceNotes?: string[];
  }) => Promise<void>;
  onRecordPayment: (payload: {
    amount: number;
    paymentMode: "cash" | "upi";
    note?: string;
    sourceMessageId?: string;
  }) => Promise<void>;
  onStepCompleted: (step: "save" | "retrieve" | "continue") => void;
}) {
  const [messageInput, setMessageInput] = useState("");
  const [activeMessageId, setActiveMessageId] = useState<string | undefined>(undefined);
  const [draft, setDraft] = useState<ParsedDraft | null>(null);
  const [editableItems, setEditableItems] = useState<OrderLineItem[]>([]);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("baki");
  const [paidNowInput, setPaidNowInput] = useState<string>("");
  const [selectedCatalogId, setSelectedCatalogId] = useState(catalog[0]?.id ?? "");
  const [loadingParse, setLoadingParse] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<"bn-IN" | "en-IN">("bn-IN");
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const SpeechRecCtor =
    typeof window !== "undefined"
      ? ((window as unknown as Record<string, unknown>).SpeechRecognition ??
          (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as
          | (new () => BrowserSpeechRecognition)
          | undefined
      : undefined;

  function toggleVoiceCapture() {
    if (!SpeechRecCtor) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const rec = new SpeechRecCtor();
    rec.lang = voiceLang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? "";
      if (transcript) {
        setMessageInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  function applyParsedDraft(parsed: ParsedDraft, messageId?: string) {
    setActiveMessageId(messageId);
    setDraft(parsed);
    setEditableItems(parsed.items);
    setPaymentMode(parsed.detectedPaymentMode);
    if (parsed.detectedPaymentMode === "partial") {
      const half = Math.round(parsed.estimatedTotal * (parsed.detectedPartialRatio ?? 0.5));
      setPaidNowInput(String(half));
    } else {
      setPaidNowInput("");
    }
  }

  async function handleParseNewMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!messageInput.trim()) return;
    setLoadingParse(true);
    try {
      const { messageId, draft: parsed } = await onIngestAndParse(messageInput.trim());
      applyParsedDraft(parsed, messageId);
      onStepCompleted("save");
      if (parsed.recalledBriefing.citations.length > 0 || parsed.isRepeatOrder) {
        onStepCompleted("retrieve");
      }
    } finally {
      setLoadingParse(false);
    }
  }

  async function handleOpenPending(msg: InboxMessage) {
    setLoadingParse(true);
    try {
      setMessageInput(msg.rawText);
      const parsed = await onParseExistingMessage(msg);
      applyParsedDraft(parsed, msg.id);
      onStepCompleted("retrieve");
    } finally {
      setLoadingParse(false);
    }
  }

  function updateQty(index: number, delta: number) {
    setEditableItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const step = item.unit === "kg" || item.unit === "L" ? 0.5 : 1;
        const nextQty = Math.max(0.5, Number((item.qty + delta * step).toFixed(2)));
        return {
          ...item,
          qty: nextQty,
          totalPrice: Math.round(nextQty * item.unitPrice),
        };
      })
    );
  }

  function removeItem(index: number) {
    setEditableItems((prev) => prev.filter((_, idx) => idx !== index));
  }

  function addCatalogItem() {
    const cat = catalog.find((c) => c.id === selectedCatalogId);
    if (!cat) return;
    setEditableItems((prev) => {
      const existingIdx = prev.findIndex((i) => i.catalogId === cat.id);
      if (existingIdx >= 0) {
        return prev.map((item, idx) => {
          if (idx !== existingIdx) return item;
          const nextQty = Number((item.qty + cat.defaultQty).toFixed(2));
          return { ...item, qty: nextQty, totalPrice: Math.round(nextQty * item.unitPrice) };
        });
      }
      return [
        ...prev,
        {
          catalogId: cat.id,
          name: cat.name,
          qty: cat.defaultQty,
          unit: cat.unit,
          unitPrice: cat.pricePerUnit,
          totalPrice: Math.round(cat.defaultQty * cat.pricePerUnit),
        },
      ];
    });
  }

  const orderTotal = editableItems.reduce((sum, item) => sum + Math.round(item.totalPrice), 0);
  const paidNowNum =
    paymentMode === "cash" || paymentMode === "upi"
      ? orderTotal
      : paymentMode === "partial"
        ? Math.max(0, Math.min(orderTotal, Math.round(Number(paidNowInput || Math.round(orderTotal / 2)))))
        : 0;
  const dueAdded = Math.max(0, orderTotal - paidNowNum);
  const projectedBalance = customer.currentBalance + dueAdded;

  async function handleConfirmOrder() {
    if (editableItems.length === 0) return;
    setSavingOrder(true);
    try {
      await onConfirmOrder({
        items: editableItems,
        paymentMode,
        paidNow: paymentMode === "partial" ? paidNowNum : undefined,
        sourceMessageId: activeMessageId,
        rawText: draft?.rawText ?? messageInput,
        promiseNote: draft?.promiseNote,
        preferenceNotes: draft?.preferenceNotes,
      });
      onStepCompleted("continue");
      setDraft(null);
      setEditableItems([]);
      setMessageInput("");
      setActiveMessageId(undefined);
    } finally {
      setSavingOrder(false);
    }
  }

  async function handleConfirmDetectedPayment() {
    if (!draft?.detectedPaymentAmount) return;
    setSavingOrder(true);
    try {
      await onRecordPayment({
        amount: draft.detectedPaymentAmount,
        paymentMode: draft.detectedPaymentMode === "upi" ? "upi" : "cash",
        note: draft.rawText,
        sourceMessageId: activeMessageId,
      });
      onStepCompleted("continue");
      setDraft(null);
      setMessageInput("");
      setActiveMessageId(undefined);
    } finally {
      setSavingOrder(false);
    }
  }

  return (
    <div className="workspace-body">
      {/* Pending Incoming WhatsApp Messages */}
      {pendingMessages.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-secondary)", textTransform: "uppercase" }}>
            Pending Incoming WhatsApp Messages ({pendingMessages.length})
          </div>
          {pendingMessages.map((msg) => (
            <div key={msg.id} className="pending-msg-card">
              <div className="msg-head">
                <span className="msg-channel">
                  <MessageSquare size={13} /> WhatsApp · {formatShortDate(msg.receivedAt)}
                </span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={loadingParse}
                  onClick={() => handleOpenPending(msg)}
                >
                  Recall Memory &amp; Prepare Bill
                </button>
              </div>
              <p className="msg-quote">“{msg.rawText}”</p>
            </div>
          ))}
        </div>
      )}

      {/* WhatsApp / Counter / Bengali Voice Capture */}
      <form className="composer-card" onSubmit={handleParseNewMessage}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <strong style={{ fontSize: 13 }}>Capture WhatsApp / Voice Order for {customer.name}</strong>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {SpeechRecCtor && (
              <>
                <select
                  className="input-box"
                  style={{ width: "auto", padding: "3px 7px", fontSize: 11.5 }}
                  value={voiceLang}
                  onChange={(e) => setVoiceLang(e.target.value as "bn-IN" | "en-IN")}
                >
                  <option value="bn-IN">বাংলা Voice</option>
                  <option value="en-IN">English Voice</option>
                </select>
                <button
                  type="button"
                  className={`btn btn-sm ${listening ? "btn-primary" : ""}`}
                  onClick={toggleVoiceCapture}
                  title="Dictate voice order"
                >
                  {listening ? <MicOff size={13} /> : <Mic size={13} />}
                  {listening ? "Listening..." : "Voice Note"}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="sample-chips">
          {QUICK_MESSAGE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className="sample-chip"
              onClick={() => setMessageInput(preset.text)}
            >
              + {preset.label}
            </button>
          ))}
        </div>

        <textarea
          className="input-box"
          placeholder="Paste WhatsApp message here (e.g., 'same as last week, plus 2 kg atta' or 'ager barer moto chal ar tel')"
          value={messageInput}
          onChange={(e) => setMessageInput(e.target.value)}
        />

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
            Shop Space: <span className="mono">{customer.geniffySpace}</span> · Customer Filter:{" "}
            <span className="mono">{customer.customerLabel}</span>
          </span>
          <button type="submit" className="btn btn-primary" disabled={loadingParse || !messageInput.trim()}>
            <Sparkles size={14} />
            {loadingParse ? "Running Geniffy briefing()..." : "Briefing & Prepare Order"}
          </button>
        </div>
      </form>

      {/* Recalled Geniffy briefing() Card + Editable Bill Slip */}
      {draft && (
        <>
          <div className="memory-brief-box">
            <div className="brief-title">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <BookMarked size={14} /> Geniffy briefing() Recall · {customer.name}
              </span>
              <span className="badge badge-memory">Label: {customer.customerLabel}</span>
            </div>

            {customer.currentBalance > 0 && (
              <div
                className="rule-item"
                style={{
                  borderColor: "var(--baki-border)",
                  background: "var(--baki-bg)",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <AlertTriangle size={15} color="var(--baki-text)" />
                <span>
                  <strong>Pending Due Flagged:</strong> {customer.name} currently has{" "}
                  <strong className="mono" style={{ color: "var(--baki-text)" }}>
                    ₹{customer.currentBalance.toLocaleString("en-IN")}
                  </strong>{" "}
                  due in Khata.
                </span>
              </div>
            )}

            {draft.recalledBriefing.preferences.length > 0 || draft.recalledBriefing.openPromises.length > 0 ? (
              <div className="rule-pills">
                {draft.recalledBriefing.preferences.map((pref) => (
                  <div key={pref.id} className="rule-item">
                    <div>{pref.text}</div>
                    <div className="citation-line">
                      Source: “{pref.quote}” · {pref.sourceTitle}
                      {pref.geniffySourceId ? ` (${pref.geniffySourceId})` : ""}
                    </div>
                  </div>
                ))}
                {draft.recalledBriefing.openPromises.map((prom) => (
                  <div key={prom.id} className="rule-item" style={{ borderColor: "var(--amber-border)", background: "#fffaf0" }}>
                    <div>
                      <strong>Active Due / Promise:</strong> {prom.text}
                    </div>
                    <div className="citation-line">
                      Source: “{prom.quote}” · {prom.sourceTitle}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: 12.5, color: "var(--ink-secondary)" }}>{draft.recalledBriefing.summary}</div>
            )}
          </div>

          {/* Payment Detected Card */}
          {draft.detectedPaymentAmount && editableItems.length === 0 ? (
            <div className="slip-card">
              <div className="slip-head">
                <strong>Detected Payment (Jama)</strong>
                <span className="badge badge-paid">{draft.detectedPaymentMode.toUpperCase()}</span>
              </div>
              <div style={{ padding: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700 }} className="mono">
                    ₹{draft.detectedPaymentAmount.toLocaleString("en-IN")} received
                  </div>
                  <div style={{ fontSize: 12.5, color: "var(--ink-secondary)", marginTop: 2 }}>
                    Pending Baki: ₹{customer.currentBalance.toLocaleString("en-IN")} → New Baki:{" "}
                    <strong>₹{Math.max(0, customer.currentBalance - draft.detectedPaymentAmount).toLocaleString("en-IN")}</strong>{" "}
                    (calls Geniffy <span className="mono">correct()</span>)
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-jama"
                  disabled={savingOrder}
                  onClick={handleConfirmDetectedPayment}
                >
                  <Check size={14} /> {savingOrder ? "Saving..." : "Confirm Jama & Update Geniffy"}
                </button>
              </div>
            </div>
          ) : (
            <div className="slip-card">
              <div className="slip-head">
                <div>
                  <strong>Order Slip Draft</strong>
                  {draft.isRepeatOrder && (
                    <span className="badge badge-memory" style={{ marginLeft: 8 }}>
                      <RotateCcw size={11} /> Repeat basket auto-filled from memory
                    </span>
                  )}
                </div>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <select
                    className="input-box"
                    style={{ width: "auto", padding: "4px 8px", fontSize: 12 }}
                    value={selectedCatalogId}
                    onChange={(e) => setSelectedCatalogId(e.target.value)}
                  >
                    {catalog.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (₹{c.pricePerUnit}/{c.unit})
                      </option>
                    ))}
                  </select>
                  <button type="button" className="btn btn-sm" onClick={addCatalogItem}>
                    <Plus size={13} /> Add
                  </button>
                </div>
              </div>

              {editableItems.length > 0 ? (
                <table className="ledger-table">
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Qty</th>
                      <th className="num">Rate</th>
                      <th className="num">Amount</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {editableItems.map((item, idx) => (
                      <tr key={`${item.catalogId}-${idx}`}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{item.name}</div>
                          {item.note && (
                            <div style={{ fontSize: 11.5, color: "var(--jama-text)", marginTop: 2 }}>{item.note}</div>
                          )}
                        </td>
                        <td>
                          <div className="qty-controls">
                            <button type="button" className="qty-btn" onClick={() => updateQty(idx, -1)}>
                              -
                            </button>
                            <span className="mono" style={{ minWidth: 52, textAlign: "center" }}>
                              {item.qty} {item.unit}
                            </span>
                            <button type="button" className="qty-btn" onClick={() => updateQty(idx, 1)}>
                              +
                            </button>
                          </div>
                        </td>
                        <td className="num mono">₹{item.unitPrice}</td>
                        <td className="num mono" style={{ fontWeight: 700 }}>
                          ₹{item.totalPrice.toLocaleString("en-IN")}
                        </td>
                        <td className="num">
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: "3px 6px" }}
                            onClick={() => removeItem(idx)}
                            title="Remove item"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div style={{ padding: 14, fontSize: 13, color: "var(--ink-secondary)" }}>
                  No catalog items matched automatically — pick an item from the dropdown above to build the slip.
                </div>
              )}

              <div className="slip-footer">
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <div className="mode-selector">
                      <button
                        type="button"
                        className={`mode-btn ${paymentMode === "baki" ? "active" : ""}`}
                        onClick={() => setPaymentMode("baki")}
                      >
                        Full Baki
                      </button>
                      <button
                        type="button"
                        className={`mode-btn ${paymentMode === "partial" ? "active" : ""}`}
                        onClick={() => {
                          setPaymentMode("partial");
                          setPaidNowInput(String(Math.round(orderTotal / 2)));
                        }}
                      >
                        Pay Half / Partial
                      </button>
                      <button
                        type="button"
                        className={`mode-btn ${paymentMode === "upi" ? "active paid" : ""}`}
                        onClick={() => setPaymentMode("upi")}
                      >
                        Paid UPI
                      </button>
                      <button
                        type="button"
                        className={`mode-btn ${paymentMode === "cash" ? "active paid" : ""}`}
                        onClick={() => setPaymentMode("cash")}
                      >
                        Paid Cash
                      </button>
                    </div>

                    {paymentMode === "partial" && (
                      <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12 }}>
                        Paid Now ₹
                        <input
                          type="number"
                          min={0}
                          max={orderTotal}
                          className="input-box mono"
                          style={{ width: 88, padding: "4px 6px" }}
                          value={paidNowInput}
                          onChange={(e) => setPaidNowInput(e.target.value)}
                        />
                      </label>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--ink-secondary)" }}>
                    Bill: <strong className="mono">₹{orderTotal.toLocaleString("en-IN")}</strong> · Paid:{" "}
                    <strong className="mono">₹{paidNowNum.toLocaleString("en-IN")}</strong> · Added Baki:{" "}
                    <strong className="mono">₹{dueAdded.toLocaleString("en-IN")}</strong> · Total Due After:{" "}
                    <strong className="mono" style={{ color: projectedBalance > 0 ? "var(--baki-text)" : "var(--jama-text)" }}>
                      ₹{projectedBalance.toLocaleString("en-IN")}
                    </strong>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={savingOrder || editableItems.length === 0}
                  onClick={handleConfirmOrder}
                >
                  <Check size={14} />
                  {savingOrder ? "Saving to Khata..." : "Confirm & Save to Khata + Geniffy"}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
